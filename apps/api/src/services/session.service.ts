import redis from "../lib/redis.js";
import { generateAccessToken } from "../lib/jwt.js";
import { unauthorized } from "../lib/errors.js";
import { hashToken, newToken } from "../lib/tokens.js";

const REFRESH_TOKEN_EXPIRES_IN = Number(process.env.REFRESH_TOKEN_EXPIRES_IN || 604800);

const refreshKey = (token: string) => `auth:refresh:${hashToken(token)}`;
const revokedKey = (userId: string) => `auth:revoked:${userId}`;

/** What a refresh or reset token stands for: whose it is, and when it was issued. */
export const grantFor = (userId: string) => `${userId}:${Date.now()}`;

/** The user a stored grant belongs to, or null if it was issued before their sessions were revoked. */
export async function readGrant(grant: string): Promise<string | null> {
    // Sessions from before grants had a time are just the user id: treat them as the oldest.
    const [userId, issuedAt = "0"] = grant.split(":");
    const revokedAt = await redis.get(revokedKey(userId));
    return revokedAt && Number(issuedAt) < Number(revokedAt) ? null : userId;
}

export async function startSession(user: { id: string; name: string; email: string }) {
    const refreshToken = newToken(64);
    await redis.set(refreshKey(refreshToken), grantFor(user.id), { EX: REFRESH_TOKEN_EXPIRES_IN });

    return {
        user: { id: user.id, name: user.name, email: user.email },
        accessToken: generateAccessToken(user.id),
        refreshToken,
    };
}

export async function refreshAccessToken(refreshToken: string) {
    const grant = await redis.get(refreshKey(refreshToken));
    const userId = grant && (await readGrant(grant));
    if (!userId) throw unauthorized("Invalid or expired refresh token");

    return { accessToken: generateAccessToken(userId) };
}

export async function endSession(refreshToken: string) {
    await redis.del(refreshKey(refreshToken));
}

/**
 * Signs the user out everywhere and voids their unused reset links.
 * Access tokens already handed out keep working until they expire (15 minutes by default).
 */
export async function revokeSessions(userId: string) {
    await redis.set(revokedKey(userId), String(Date.now()), { EX: REFRESH_TOKEN_EXPIRES_IN });
}
