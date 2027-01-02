import prisma from "../lib/prisma.js";
import redis, { takeKey } from "../lib/redis.js";
import { badRequest } from "../lib/errors.js";
import { createGoogleAuthRequest, fetchGoogleProfile, type GoogleProfile } from "../lib/google.js";
import { hashToken, newToken } from "../lib/tokens.js";
import { isUniqueViolation } from "../lib/prisma-errors.js";
import { revokeSessions, startSession } from "./session.service.js";

/** How long someone has to get through Google's pages. */
export const GOOGLE_STATE_TTL = 10 * 60;
/** How long the web app has to collect the session after the redirect back. */
export const GOOGLE_HANDOFF_TTL = 60;

const stateKey = (state: string) => `auth:google-state:${hashToken(state)}`;
const handoffKey = (handoff: string) => `auth:google-handoff:${hashToken(handoff)}`;

/** Why a Google sign-in ended; the sign-in page turns these into messages. */
export type GoogleErrorCode = "google_failed" | "google_unverified" | "google_conflict";

export class GoogleSignInError extends Error {
    constructor(public readonly code: GoogleErrorCode) {
        super(code);
    }
}

export async function startGoogleSignIn(next: string | null) {
    const state = newToken();
    const nonce = newToken();
    const { url, codeVerifier } = await createGoogleAuthRequest(state, nonce);
    await redis.set(stateKey(state), JSON.stringify({ codeVerifier, nonce, next }), { EX: GOOGLE_STATE_TTL });
    return { url, state };
}

/** Handles Google's redirect back. Returns a one-time secret the browser trades for a session. */
export async function finishGoogleSignIn(state: string, code: string): Promise<string> {
    const value = await takeKey(stateKey(state));
    if (!value) throw new GoogleSignInError("google_failed");
    const { codeVerifier, nonce, next } = JSON.parse(value) as { codeVerifier: string; nonce: string; next: string | null };

    const user = await findOrCreateGoogleUser(await fetchGoogleProfile(code, codeVerifier, nonce));

    const handoff = newToken();
    await redis.set(handoffKey(handoff), JSON.stringify({ userId: user.id, next }), { EX: GOOGLE_HANDOFF_TTL });
    return handoff;
}

export async function exchangeGoogleHandoff(handoff: string | null) {
    const value = handoff && (await takeKey(handoffKey(handoff)));
    const { userId, next } = value ? (JSON.parse(value) as { userId: string; next: string | null }) : { userId: null, next: null };
    const user = userId ? await prisma.user.findUnique({ where: { id: userId } }) : null;
    if (!user) throw badRequest("Google sign-in timed out. Please try again.");
    return { ...(await startSession(user)), next };
}

async function findOrCreateGoogleUser(profile: GoogleProfile, retry = true) {
    const { googleId } = profile;
    const linked = await prisma.user.findUnique({ where: { googleId } });
    if (linked) return linked;

    // From here on the email decides which account this is, so Google must vouch for it.
    const email = profile.email.trim().toLowerCase();
    if (!email || !profile.emailVerified) throw new GoogleSignInError("google_unverified");

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing?.googleId) throw new GoogleSignInError("google_conflict");

    if (existing) {
        // If the address was never confirmed, whoever set the password may not own it:
        // drop that password and its sessions rather than share the account with them.
        const trusted = existing.emailVerifiedAt !== null;
        const user = await prisma.user.update({
            where: { id: existing.id },
            data: { googleId, ...(!trusted && { emailVerifiedAt: new Date(), passwordHash: null }) },
        });
        if (!trusted) await revokeSessions(user.id);
        return user;
    }

    try {
        const name = profile.name?.trim() || email.split("@")[0];
        return await prisma.user.create({ data: { name, email, googleId, emailVerifiedAt: new Date() } });
    } catch (error) {
        // Created by another request in the meantime (a double click, or an email confirmation).
        if (retry && isUniqueViolation(error)) return findOrCreateGoogleUser(profile, false);
        throw error;
    }
}
