import type { Request } from "express";
import type { z } from "zod";
import { badRequest, unauthorized } from "./errors.js";

/**
 * Parses `data` with `schema`, returning the typed result.
 * On failure throws a 400 carrying the first issue's message, so clients
 * keep receiving a single human-readable `{ message }`.
 */
export function parse<S extends z.ZodType>(schema: S, data: unknown): z.output<S> {
    const result = schema.safeParse(data ?? {});
    if (!result.success) {
        throw badRequest(result.error.issues[0]?.message ?? "Invalid request");
    }
    return result.data;
}

/** The authenticated user's id; authMiddleware must run before this. */
export function requireUserId(req: Request): string {
    if (!req.userId) {
        throw unauthorized("Authentication required");
    }
    return req.userId;
}

/** A named route parameter (default `:id`). Express 5 types params as string | string[]. */
export function routeParam(req: Request, name = "id"): string {
    const value = req.params[name];
    return Array.isArray(value) ? value[0] : value;
}
