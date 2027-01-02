import { z } from "zod";
import { safePath } from "../lib/tokens.js";
import { EMAIL_REGEX, requiredString } from "./common.js";

const REGISTER_REQUIRED = "Name, email and password are required";
const LOGIN_REQUIRED = "Email and password are required";
const REFRESH_REQUIRED = "Refresh token is required";
const EMAIL_INVALID = "Valid email is required";
const LINK_INVALID = "This link is incomplete. Open it from the email again.";

// Passwords are never trimmed: whitespace is part of the secret.
const password = (message: string) => z.string({ error: message }).min(1, message);

// bcrypt ignores everything after 72 bytes, so longer passwords are refused rather than cut.
const newPassword = (message: string) =>
    password(message)
        .min(8, "Password must be at least 8 characters")
        .refine((value) => Buffer.byteLength(value) <= 72, "Password is too long (72 characters at most)");

const email = (message: string) => requiredString(message).max(254, EMAIL_INVALID).regex(EMAIL_REGEX, EMAIL_INVALID);
const linkToken = z.string({ error: LINK_INVALID }).regex(/^[0-9a-f]{64}$/, LINK_INVALID);

export const registerSchema = z.object({
    name: requiredString(REGISTER_REQUIRED).max(100, "Name is too long (100 characters at most)"),
    email: email(REGISTER_REQUIRED),
    password: newPassword(REGISTER_REQUIRED),
    // Where to go after confirming, such as an invitation. Anything unsafe is dropped.
    next: z.unknown().optional().transform(safePath),
});

export const verifyEmailSchema = z.object({ token: linkToken });

export const forgotPasswordSchema = z.object({ email: email("Email is required") });

export const resetPasswordSchema = z.object({
    token: linkToken,
    password: newPassword("Password is required"),
});

export const loginSchema = z.object({
    email: requiredString(LOGIN_REQUIRED),
    password: password(LOGIN_REQUIRED),
});

export const refreshTokenSchema = z.object({
    refreshToken: z.string({ error: REFRESH_REQUIRED }).min(1, REFRESH_REQUIRED),
});
