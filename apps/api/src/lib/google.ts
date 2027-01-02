import "dotenv/config";
import { CodeChallengeMethod, OAuth2Client } from "google-auth-library";
import { APP_URL } from "./config.js";

export interface GoogleProfile {
    googleId: string;
    email: string;
    emailVerified: boolean;
    name: string | null;
}

const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET } = process.env;
// Must match an "Authorized redirect URI" of the OAuth client in Google Cloud exactly.
const REDIRECT_URI = process.env.GOOGLE_REDIRECT_URI || `${APP_URL}/api/auth/google/callback`;

const createClient = () =>
    new OAuth2Client({ clientId: GOOGLE_CLIENT_ID, clientSecret: GOOGLE_CLIENT_SECRET, redirectUri: REDIRECT_URI });

export const isGoogleEnabled = () => Boolean(GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET);

/** The Google page to send the browser to, and the PKCE secret to keep for `fetchGoogleProfile`. */
export async function createGoogleAuthRequest(state: string, nonce: string) {
    const client = createClient();
    const { codeVerifier, codeChallenge } = await client.generateCodeVerifierAsync();
    const url = client.generateAuthUrl({
        scope: ["openid", "email", "profile"],
        prompt: "select_account",
        state,
        nonce,
        code_challenge: codeChallenge,
        code_challenge_method: CodeChallengeMethod.S256,
    });
    return { url, codeVerifier };
}

/** Trades the code Google sent back for the person's identity. Throws if anything doesn't check out. */
export async function fetchGoogleProfile(code: string, codeVerifier: string, nonce: string): Promise<GoogleProfile> {
    const client = createClient();
    const { tokens } = await client.getToken({ code, codeVerifier });
    if (!tokens.id_token) throw new Error("Google returned no ID token");

    // Checks the signature, issuer, audience and expiry; the nonce is ours to check.
    const ticket = await client.verifyIdToken({ idToken: tokens.id_token, audience: GOOGLE_CLIENT_ID });
    const payload = ticket.getPayload();
    if (!payload || payload.nonce !== nonce) throw new Error("Google ID token nonce mismatch");

    return {
        googleId: payload.sub,
        email: payload.email ?? "",
        emailVerified: payload.email_verified === true,
        name: payload.name ?? null,
    };
}
