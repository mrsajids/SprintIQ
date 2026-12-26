import type { Request, Response } from "express";
import { parse } from "../lib/validate.js";
import { loginSchema, refreshTokenSchema, registerSchema } from "../schemas/auth.schemas.js";
import {
    registerUser,
    loginUser,
    refreshAccessToken,
    logoutUser,
} from "../services/auth.service.js";

export async function register(req: Request, res: Response) {
    const { name, email, password } = parse(registerSchema, req.body);
    const user = await registerUser(name, email, password);

    res.status(201).json({ message: "User registered successfully", user });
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
    await logoutUser(refreshToken);

    res.status(200).json({ message: "Logged out successfully" });
}
