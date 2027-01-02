import type { CookieOptions, Request, Response } from "express";
import { APP_URL } from "../lib/config.js";
import { isGoogleEnabled } from "../lib/google.js";
import { safePath } from "../lib/tokens.js";
import {
    exchangeGoogleHandoff,
    finishGoogleSignIn,
    GOOGLE_HANDOFF_TTL,
    GOOGLE_STATE_TTL,
    GoogleSignInError,
    startGoogleSignIn,
} from "../services/google.service.js";

const STATE_COOKIE = "sprintiq_google_state";
const HANDOFF_COOKIE = "sprintiq_google_handoff";

// Lax: sent when Google redirects back here, but not with requests other sites make.
const cookieOptions: CookieOptions = {
    httpOnly: true,
    sameSite: "lax",
    secure: APP_URL.startsWith("https:"),
    path: "/api/auth/google",
};

function readCookie(req: Request, name: string): string | null {
    for (const pair of (req.headers.cookie ?? "").split(";")) {
        const [key, value] = pair.trim().split("=");
        if (key === name && value) return value;
    }
    return null;
}

const toLogin = (res: Response, error: string) => res.redirect(`${APP_URL}/login?error=${error}`);

export function providers(_req: Request, res: Response) {
    res.json({ google: isGoogleEnabled() });
}

/** Opened by the browser itself, so problems redirect to the sign-in page instead of returning JSON. */
export async function googleStart(req: Request, res: Response) {
    if (!isGoogleEnabled()) return toLogin(res, "google_unavailable");
    try {
        const { url, state } = await startGoogleSignIn(safePath(req.query.next));
        res.cookie(STATE_COOKIE, state, { ...cookieOptions, maxAge: GOOGLE_STATE_TTL * 1000 });
        res.redirect(url);
    } catch (error) {
        console.error("[google] could not start sign-in:", error);
        toLogin(res, "google_failed");
    }
}

export async function googleCallback(req: Request, res: Response) {
    const { state, code, error } = req.query;
    const expectedState = readCookie(req, STATE_COOKIE);
    res.clearCookie(STATE_COOKIE, cookieOptions);

    if (error === "access_denied") return toLogin(res, "google_cancelled");
    // The cookie ties the answer to the browser that asked, so nobody can be signed in to someone else's account by a link.
    if (typeof state !== "string" || typeof code !== "string" || state !== expectedState) {
        return toLogin(res, "google_failed");
    }

    try {
        const handoff = await finishGoogleSignIn(state, code);
        res.cookie(HANDOFF_COOKIE, handoff, { ...cookieOptions, maxAge: GOOGLE_HANDOFF_TTL * 1000 });
        res.redirect(`${APP_URL}/auth/google`);
    } catch (e) {
        if (e instanceof GoogleSignInError) return toLogin(res, e.code);
        // Only the message: the error from a failed token request holds the client secret.
        console.error("[google] sign-in failed:", e instanceof Error ? e.message : "unknown error");
        toLogin(res, "google_failed");
    }
}

export async function googleExchange(req: Request, res: Response) {
    const handoff = readCookie(req, HANDOFF_COOKIE);
    res.clearCookie(HANDOFF_COOKIE, cookieOptions);
    res.json(await exchangeGoogleHandoff(handoff));
}
