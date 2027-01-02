import type { NextFunction, Request, Response } from "express";
import { AppError } from "../lib/errors.js";

/** Unknown routes get JSON instead of Express's default HTML page. */
export function notFoundHandler(_req: Request, res: Response) {
    res.status(404).json({ message: "Route not found" });
}

/**
 * The single place errors become HTTP responses. Express 5 forwards
 * rejected promises from async handlers here automatically.
 */
export function errorHandler(
    error: unknown,
    req: Request,
    res: Response,
    // Express identifies error handlers by their four parameters.
    _next: NextFunction
) {
    if (error instanceof AppError) {
        return res.status(error.status).json({ message: error.message, ...(error.code && { code: error.code }) });
    }

    // Malformed JSON body rejected by express.json().
    if (error instanceof SyntaxError && "body" in error) {
        return res.status(400).json({ message: "Invalid JSON body" });
    }

    console.error(`${req.method} ${req.originalUrl} failed:`, error);
    return res.status(500).json({ message: "Internal server error" });
}
