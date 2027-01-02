import bcrypt from "bcrypt";
import prisma from "../lib/prisma.js";
import redis, { takeKey } from "../lib/redis.js";
import { badRequest, conflict, forbidden, tooManyRequests, unauthorized, unavailable } from "../lib/errors.js";
import { alreadyRegisteredEmail, confirmEmail, resetPasswordEmail } from "../lib/emails.js";
import { canSendEmail, checkEmailServer, sendEmail, type Email } from "../lib/mailer.js";
import { hashToken, newToken } from "../lib/tokens.js";
import { isUniqueViolation } from "../lib/prisma-errors.js";
import { grantFor, readGrant, revokeSessions, startSession } from "./session.service.js";

const SALT_ROUNDS = 12;
const SIGNUP_TTL = 24 * 60 * 60;
const RESET_TTL = 60 * 60;
const EMAILS_PER_HOUR = 5;

/** A sign-up waiting for its email to be confirmed. No User row exists until then. */
interface PendingSignup {
    name: string;
    email: string;
    passwordHash: string;
    next: string | null;
}

const signupKey = (token: string) => `auth:signup:${hashToken(token)}`;
const pendingKey = (email: string) => `auth:pending:${email}`;
const emailCountKey = (email: string) => `auth:email-count:${email}`;
const resetKey = (token: string) => `auth:reset:${hashToken(token)}`;

const normalizeEmail = (email: string) => email.trim().toLowerCase();

/** Compared against when there is no password to check, so those sign-ins take just as long. */
let dummyHash: Promise<string> | undefined;
const getDummyHash = () => (dummyHash ??= bcrypt.hash(newToken(), SALT_ROUNDS));

/** Counts an email to this address; false once it has had its share for the hour. */
async function withinEmailLimit(email: string) {
    const key = emailCountKey(email);
    // The first email starts the hour; later ones leave its expiry alone.
    const [, count] = await redis.multi().set(key, "0", { EX: 3600, NX: true }).incr(key).execTyped();
    return count <= EMAILS_PER_HOUR;
}

/** Gives back an email that was counted but couldn't be sent. */
async function uncountEmail(email: string) {
    const key = emailCountKey(email);
    // Set first, in case the hour just ended: a counter must never be left without an expiry.
    await redis.multi().set(key, "1", { EX: 3600, NX: true }).decr(key).exec();
}

/** Runs before looking the address up, so the answer is the same whether or not it has an account. */
async function assertCanEmail(email: string) {
    if (!canSendEmail()) {
        console.error("[email] SMTP_HOST is not set: sign-up and password reset are unavailable");
        throw unavailable("Email isn't set up on this server yet, so this isn't available.");
    }
    if (!(await withinEmailLimit(email))) {
        throw tooManyRequests("Too many emails were requested for this address. Try again in an hour.");
    }
}

/** Runs a step of sending to this address, turning a failure into an error the person can see. */
async function orSendFailure(address: string, step: () => Promise<void>) {
    try {
        await step();
    } catch (error) {
        console.error("[email] sending failed:", error);
        await uncountEmail(address);
        throw unavailable("Failed to send the email. Please try again in a few minutes.");
    }
}

const deliver = (email: Email) => orSendFailure(email.to, () => sendEmail(email));

async function sendConfirmation(signup: PendingSignup) {
    const token = newToken();
    const value = JSON.stringify(signup);
    await redis.set(signupKey(token), value, { EX: SIGNUP_TTL });
    await redis.set(pendingKey(signup.email), value, { EX: SIGNUP_TTL });
    await deliver(confirmEmail(signup.email, token));
}

/** Always ends the same way for the caller; only the inbox owner learns whether an account exists. */
export async function registerUser(name: string, email: string, password: string, next: string | null = null) {
    const normalizedEmail = normalizeEmail(email);
    await assertCanEmail(normalizedEmail);

    // Hashed before the lookup result is used, so existing addresses don't answer faster.
    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
    const existingUser = await prisma.user.findUnique({ where: { email: normalizedEmail }, select: { id: true } });

    if (existingUser) {
        await deliver(alreadyRegisteredEmail(normalizedEmail));
    } else {
        await sendConfirmation({ name: name.trim(), email: normalizedEmail, passwordHash, next });
    }
}

/** Creates the account from a confirmation link and signs it in. */
export async function confirmSignup(token: string) {
    const value = await takeKey(signupKey(token));
    if (!value) {
        throw badRequest("This confirmation link has expired or was already used. Try signing in, or sign up again.");
    }
    const { name, email, passwordHash, next } = JSON.parse(value) as PendingSignup;

    try {
        const user = await prisma.user.create({ data: { name, email, passwordHash, emailVerifiedAt: new Date() } });
        await redis.del(pendingKey(email));
        return { ...(await startSession(user)), next };
    } catch (error) {
        if (isUniqueViolation(error)) throw conflict("This email already has an account. Sign in instead.");
        // Nothing was created: let the link be tried again.
        await redis.set(signupKey(token), value, { EX: SIGNUP_TTL });
        throw error;
    }
}

export async function loginUser(email: string, password: string) {
    const normalizedEmail = normalizeEmail(email);
    const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });

    const pendingValue = user ? null : await redis.get(pendingKey(normalizedEmail));
    const pending = pendingValue ? (JSON.parse(pendingValue) as PendingSignup) : null;

    const passwordHash = user?.passwordHash ?? pending?.passwordHash;
    const passwordMatches = await bcrypt.compare(password, passwordHash ?? (await getDummyHash()));
    if (!passwordHash || !passwordMatches) throw unauthorized("Invalid email or password");

    if (user) return startSession(user);

    // The right password for an unconfirmed sign-up: send a fresh link, as the first may be lost.
    const sent = canSendEmail() && (await withinEmailLimit(normalizedEmail));
    if (sent) await sendConfirmation(pending!);
    throw forbidden(
        sent
            ? "Confirm your email first. We've just sent you a new link."
            : "Confirm your email first, using the link we sent you.",
        "EMAIL_NOT_CONFIRMED"
    );
}

/**
 * Says nothing about whether the address has an account; sending happens in the background for the same reason.
 * The email server is checked first, for every address, so an outage or a wrong login is still reported.
 */
export async function requestPasswordReset(email: string) {
    const normalizedEmail = normalizeEmail(email);
    await assertCanEmail(normalizedEmail);
    await orSendFailure(normalizedEmail, checkEmailServer);

    const user = await prisma.user.findUnique({ where: { email: normalizedEmail }, select: { id: true } });
    if (!user) return;

    const token = newToken();
    await redis.set(resetKey(token), grantFor(user.id), { EX: RESET_TTL });
    void deliver(resetPasswordEmail(normalizedEmail, token)).catch(() => {}); // logged in deliver
}

/** Sets a new password from a reset link and signs the user out everywhere. */
export async function resetPassword(token: string, password: string) {
    const grant = await takeKey(resetKey(token));
    const userId = grant && (await readGrant(grant));
    const user = userId ? await prisma.user.findUnique({ where: { id: userId } }) : null;
    if (!user) throw badRequest("This reset link has expired or was already used. Request a new one.");

    await prisma.user.update({
        where: { id: user.id },
        data: {
            passwordHash: await bcrypt.hash(password, SALT_ROUNDS),
            // Opening the link proved they own the address.
            emailVerifiedAt: user.emailVerifiedAt ?? new Date(),
        },
    });
    await revokeSessions(user.id);
}
