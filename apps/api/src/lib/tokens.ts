import { createHash, randomBytes } from "node:crypto";

/** A random secret to hand out. Only its hash is stored. */
export const newToken = (bytes = 32) => randomBytes(bytes).toString("hex");

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/**
 * A path inside the web app to return to, or null for anything that could lead to another site
 * (`//host`, `/\host`, and whitespace, which browsers strip from URLs).
 */
export function safePath(value: unknown): string | null {
    return typeof value === "string" && value.length <= 512 && /^\/(?!\/)[^\\\s]*$/.test(value) ? value : null;
}
