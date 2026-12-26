import { z } from "zod";
import { EMAIL_REGEX, requiredString } from "./common.js";

const REGISTER_REQUIRED = "Name, email and password are required";
const LOGIN_REQUIRED = "Email and password are required";
const REFRESH_REQUIRED = "Refresh token is required";

// Passwords are never trimmed: whitespace is part of the secret.
const password = (message: string) => z.string({ error: message }).min(1, message);

export const registerSchema = z.object({
    name: requiredString(REGISTER_REQUIRED),
    email: requiredString(REGISTER_REQUIRED).regex(EMAIL_REGEX, "Valid email is required"),
    password: password(REGISTER_REQUIRED),
});

export const loginSchema = z.object({
    email: requiredString(LOGIN_REQUIRED),
    password: password(LOGIN_REQUIRED),
});

export const refreshTokenSchema = z.object({
    refreshToken: z.string({ error: REFRESH_REQUIRED }).min(1, REFRESH_REQUIRED),
});
