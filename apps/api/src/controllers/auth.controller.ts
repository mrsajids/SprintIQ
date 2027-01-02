import type { Request, Response } from "express";
import { parse } from "../lib/validate.js";
import {
    forgotPasswordSchema,
    loginSchema,
    refreshTokenSchema,
    registerSchema,
    resetPasswordSchema,
    verifyEmailSchema,
} from "../schemas/auth.schemas.js";
import {
    confirmSignup,
    loginUser,
    registerUser,
    requestPasswordReset,
    resetPassword as resetPasswordWithToken,
} from "../services/auth.service.js";
import { endSession, refreshAccessToken } from "../services/session.service.js";

export async function register(req: Request, res: Response) {
    const { name, email, password, next } = parse(registerSchema, req.body);
    await registerUser(name, email, password, next);

    // 202: the account exists once the emailed link is used.
    res.status(202).json({ message: "Check your email to finish signing up" });
}

export async function verifyEmail(req: Request, res: Response) {
    const { token } = parse(verifyEmailSchema, req.body);

    res.status(201).json(await confirmSignup(token));
}

export async function forgotPassword(req: Request, res: Response) {
    const { email } = parse(forgotPasswordSchema, req.body);
    await requestPasswordReset(email);

    res.status(202).json({ message: "If that address has an account, a reset link is on its way" });
}

export async function resetPassword(req: Request, res: Response) {
    const { token, password } = parse(resetPasswordSchema, req.body);
    await resetPasswordWithToken(token, password);

    res.status(200).json({ message: "Password changed. Sign in with your new password." });
}

export async function login(req: Request, res: Response) {
    const { email, password } = parse(loginSchema, req.body);

    res.status(200).json(await loginUser(email, password));
}

export async function refresh(req: Request, res: Response) {
    const { refreshToken } = parse(refreshTokenSchema, req.body);

    res.status(200).json(await refreshAccessToken(refreshToken));
}

export async function logout(req: Request, res: Response) {
    const { refreshToken } = parse(refreshTokenSchema, req.body);
    await endSession(refreshToken);

    res.status(200).json({ message: "Logged out successfully" });
}
