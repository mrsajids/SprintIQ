// Sign-up confirmation, password reset and Google sign-in over HTTP. Emails are captured
// and Google is faked at lib/google.ts; everything else is the real app.
// Needs Redis, like http.dbtest.ts; skipped with a note when it is down.
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Email } from "../../src/lib/mailer.js";
import type { GoogleProfile } from "../../src/lib/google.js";

const mail = vi.hoisted(() => ({ sent: [] as Email[], available: true, fail: false }));
vi.mock("../../src/lib/mailer.js", () => ({
    canSendEmail: () => mail.available,
    checkEmailServer: async () => {
        if (mail.fail) throw new Error("smtp down");
    },
    sendEmail: async (email: Email) => {
        if (mail.fail) throw new Error("smtp down");
        mail.sent.push(email);
    },
}));

const google = vi.hoisted(() => ({ enabled: true, profile: null as GoogleProfile | null, calls: [] as string[][] }));
vi.mock("../../src/lib/google.js", () => ({
    isGoogleEnabled: () => google.enabled,
    createGoogleAuthRequest: async (state: string, nonce: string) => ({
        url: `https://accounts.google.test/auth?state=${state}&nonce=${nonce}`,
        codeVerifier: `verifier-for-${nonce}`,
    }),
    fetchGoogleProfile: async (...args: string[]) => {
        google.calls.push(args);
        if (!google.profile) throw new Error("bad code");
        return google.profile;
    },
}));

const { default: app } = await import("../../src/app.js");
const { default: prisma } = await import("../../src/lib/prisma.js");
const { default: redis, connectRedis } = await import("../../src/lib/redis.js");

const redisUp = await connectRedis().then(() => true, () => false);
if (!redisUp) console.warn("[auth.dbtest] Redis is not reachable: auth tests skipped");

const PASSWORD = "Secret123!";
let server: Server;
let base = "";

async function post(path: string, body: unknown = {}, headers: Record<string, string> = {}) {
    const r = await fetch(base + path, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
    return { status: r.status, body: await r.json() };
}
const open = (path: string, cookie = "") => fetch(base + path, { redirect: "manual", headers: { cookie } });
const tokenIn = (email: Email) => /#token=([0-9a-f]{64})/.exec(email.text)![1];
const register = (email: string, extra = {}) => post("/auth/register", { name: "Ada", email, password: PASSWORD, ...extra });
const login = (email: string, password = PASSWORD) => post("/auth/login", { email, password });
async function signUp(email: string) {
    await register(email);
    return (await post("/auth/verify-email", { token: tokenIn(mail.sent.at(-1)!) })).body;
}

beforeAll(async () => {
    if (!redisUp) return;
    // Counters and pending sign-ups left by an earlier run.
    const old = await redis.keys("auth:*@auth.test");
    if (old.length) await redis.del(old);
    server = app.listen(0);
    await new Promise((r) => server.once("listening", r));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
beforeEach(() => {
    Object.assign(mail, { sent: [], available: true, fail: false });
    Object.assign(google, { enabled: true, profile: null, calls: [] });
});
afterAll(async () => {
    if (server) await new Promise((r) => server.close(r));
    if (redis.isOpen) await redis.quit();
    await prisma.$disconnect();
});

describe.skipIf(!redisUp)("sign-up confirmation", () => {
    it("creates the account only once the link is used, and signs in", async () => {
        const reg = await register("New@auth.test", { next: "/invite/abc" });
        expect(reg.status).toBe(202);
        expect(mail.sent).toHaveLength(1);
        expect(mail.sent[0].to).toBe("new@auth.test");
        expect(await prisma.user.count({ where: { email: "new@auth.test" } })).toBe(0);

        const token = tokenIn(mail.sent[0]);
        const done = await post("/auth/verify-email", { token });
        expect(done.status).toBe(201);
        expect(done.body).toMatchObject({ user: { email: "new@auth.test", name: "Ada" }, next: "/invite/abc" });
        expect(done.body.accessToken).toBeTruthy();
        expect(JSON.stringify(done.body)).not.toContain("passwordHash");
        expect((await prisma.user.findUniqueOrThrow({ where: { email: "new@auth.test" } })).emailVerifiedAt).toBeTruthy();

        expect((await post("/auth/verify-email", { token })).status).toBe(400); // used
        expect((await login("new@auth.test")).status).toBe(200);
    });

    it("answers the same for an address that has an account, and tells only its inbox", async () => {
        await signUp("taken@auth.test");
        const again = await register("taken@auth.test", { password: "Different1!" });
        const fresh = await register("fresh@auth.test");
        expect(again).toEqual(fresh);
        expect(mail.sent.at(-2)!.subject).toMatch(/already have/);
        expect(mail.sent.at(-2)!.text).not.toContain("token=");
        expect((await login("taken@auth.test")).status).toBe(200); // password unchanged
    });

    it("refuses sign-in before confirmation and sends a new link, only for the right password", async () => {
        await register("wait@auth.test");
        expect((await login("wait@auth.test", "wrong-password")).status).toBe(401);
        expect(mail.sent).toHaveLength(1);
        const res = await login("wait@auth.test");
        expect(res.status).toBe(403);
        expect(res.body.code).toBe("EMAIL_NOT_CONFIRMED");
        expect(mail.sent).toHaveLength(2);
        // Either link works; the other then points to signing in.
        expect((await post("/auth/verify-email", { token: tokenIn(mail.sent[1]) })).status).toBe(201);
        expect((await post("/auth/verify-email", { token: tokenIn(mail.sent[0]) })).status).toBe(409);
    });

    it("checks input, drops unsafe return paths, and never emails the typed name", async () => {
        expect((await register("bad@auth.test", { password: "short" })).status).toBe(400);
        expect((await register("bad@auth.test", { password: "a".repeat(73) })).status).toBe(400);
        expect((await post("/auth/verify-email", { token: "nope" })).status).toBe(400);
        for (const next of ["https://evil.test", "//evil.test", "/\\evil.test", "/\t/evil.test"]) {
            await redis.del("auth:email-count:safe@auth.test");
            await register("safe@auth.test", { next, name: "Visit evil.test" });
            expect(JSON.parse((await redis.get("auth:pending:safe@auth.test"))!).next).toBeNull();
        }
        expect(JSON.stringify(mail.sent)).not.toContain("evil.test");
    });

    it("limits emails per address and reports email problems", async () => {
        for (let i = 0; i < 5; i++) expect((await register("many@auth.test")).status).toBe(202);
        expect((await register("many@auth.test")).status).toBe(429);
        expect(await redis.ttl("auth:email-count:many@auth.test")).toBeGreaterThan(0);
        // Failures are shown, the same for every address, and don't use up the limit.
        mail.fail = true;
        for (let i = 0; i < 6; i++) expect((await register("down@auth.test")).status).toBe(503);
        const failed = await post("/auth/forgot-password", { email: "down@auth.test" });
        expect(failed).toMatchObject({ status: 503, body: { message: expect.stringMatching(/^Failed to send/) } });
        expect(await post("/auth/forgot-password", { email: "taken@auth.test" })).toEqual(failed);
        expect(await redis.ttl("auth:email-count:down@auth.test")).toBeGreaterThan(0);
        mail.fail = false;
        expect((await register("down@auth.test")).status).toBe(202);
        mail.available = false;
        expect((await register("down@auth.test")).status).toBe(503);
        expect((await post("/auth/forgot-password", { email: "down@auth.test" })).status).toBe(503);
    });
});

describe.skipIf(!redisUp)("password reset", () => {
    it("changes the password once and signs out every session", async () => {
        const session = await signUp("reset@auth.test");
        mail.sent = [];
        expect((await post("/auth/forgot-password", { email: "Reset@auth.test" })).status).toBe(202);
        await post("/auth/forgot-password", { email: "reset@auth.test" });
        await vi.waitFor(() => expect(mail.sent).toHaveLength(2));
        const [first, second] = mail.sent.map(tokenIn);

        expect((await post("/auth/reset-password", { token: first, password: "short" })).status).toBe(400); // doesn't use it up
        expect((await post("/auth/reset-password", { token: first, password: "Changed123!" })).status).toBe(200);
        expect((await post("/auth/reset-password", { token: first, password: "Changed456!" })).status).toBe(400);
        expect((await post("/auth/reset-password", { token: second, password: "Changed456!" })).status).toBe(400); // older link voided
        expect((await post("/auth/refresh", { refreshToken: session.refreshToken })).status).toBe(401);

        expect((await login("reset@auth.test")).status).toBe(401);
        const again = await login("reset@auth.test", "Changed123!");
        expect(again.status).toBe(200);
        expect((await post("/auth/refresh", { refreshToken: again.body.refreshToken })).status).toBe(200);
    });

    it("answers the same for unknown addresses and sends nothing", async () => {
        await signUp("known@auth.test");
        mail.sent = [];
        const unknown = await post("/auth/forgot-password", { email: "nobody@auth.test" });
        expect(mail.sent).toHaveLength(0);
        expect(unknown).toEqual(await post("/auth/forgot-password", { email: "known@auth.test" }));
    });
});

describe.skipIf(!redisUp)("Google sign-in", () => {
    const cookieFrom = (r: Response, name: string) => r.headers.getSetCookie().find((c) => c.startsWith(`${name}=`))?.split(";")[0] ?? "";

    /** Runs the browser's part of the flow up to the redirect back to the web app. */
    async function roundTrip(next = "/dashboard") {
        const start = await open(`/auth/google?next=${encodeURIComponent(next)}`);
        const to = new URL(start.headers.get("location")!);
        const state = to.searchParams.get("state")!;
        const callback = await open(`/auth/google/callback?state=${state}&code=abc`, cookieFrom(start, "sprintiq_google_state"));
        return { start, state, nonce: to.searchParams.get("nonce")!, callback, handoff: cookieFrom(callback, "sprintiq_google_handoff") };
    }
    const signIn = async (profile: Partial<GoogleProfile>, next?: string) => {
        google.profile = { googleId: "g", email: "g@auth.test", emailVerified: true, name: "Grace", ...profile };
        const trip = await roundTrip(next);
        return { ...trip, location: trip.callback.headers.get("location"), session: await post("/auth/google/exchange", {}, { cookie: trip.handoff }) };
    };

    it("creates an account, returns to the page it started from, and works once", async () => {
        const res = await signIn({ googleId: "g1", email: "G1@auth.test" }, "/invite/xyz");
        expect(res.start.headers.getSetCookie()[0]).toMatch(/HttpOnly; SameSite=Lax/);
        expect(google.calls[0]).toEqual(["abc", `verifier-for-${res.nonce}`, res.nonce]);
        expect(res.location).toMatch(/\/auth\/google$/);
        expect(res.session.body).toMatchObject({ user: { email: "g1@auth.test", name: "Grace" }, next: "/invite/xyz" });
        expect((await post("/auth/google/exchange", {}, { cookie: res.handoff })).status).toBe(400);

        const row = await prisma.user.findUniqueOrThrow({ where: { email: "g1@auth.test" } });
        expect(row).toMatchObject({ googleId: "g1", passwordHash: null });
        expect((await login("g1@auth.test")).status).toBe(401); // no password yet
        // Same Google account with a changed address: still the same user.
        expect((await signIn({ googleId: "g1", email: "renamed@auth.test" })).session.body.user.id).toBe(row.id);
    });

    it("links a confirmed account and keeps its password and sessions", async () => {
        const session = await signUp("link@auth.test");
        const res = await signIn({ googleId: "g2", email: "link@auth.test" });
        expect(res.session.body.user.id).toBe(session.user.id);
        expect((await login("link@auth.test")).status).toBe(200);
        expect((await post("/auth/refresh", { refreshToken: session.refreshToken })).status).toBe(200);
        // A second Google account can't take it over.
        expect((await signIn({ googleId: "g2-other", email: "link@auth.test" })).location).toMatch(/error=google_conflict$/);
    });

    it("drops the password and sessions of an account whose email was never confirmed", async () => {
        const { passwordHash } = await prisma.user.findUniqueOrThrow({ where: { email: "link@auth.test" } });
        await prisma.user.create({ data: { name: "Old", email: "old@auth.test", passwordHash } });
        const old = await login("old@auth.test");
        expect(old.status).toBe(200); // accounts from before confirmation still work
        const res = await signIn({ googleId: "g3", email: "old@auth.test" });
        expect(res.session.status).toBe(200);
        expect((await login("old@auth.test")).status).toBe(401);
        expect((await post("/auth/refresh", { refreshToken: old.body.refreshToken })).status).toBe(401);
        expect((await post("/auth/refresh", { refreshToken: res.session.body.refreshToken })).status).toBe(200);
    });

    it("refuses forged, replayed, cancelled and unverified sign-ins", async () => {
        google.profile = { googleId: "g4", email: "g4@auth.test", emailVerified: true, name: null };
        const { state } = await roundTrip();
        const error = async (path: string, cookie = "") => (await open(path, cookie)).headers.get("location");
        const cookie = `sprintiq_google_state=${state}`;
        expect(await error(`/auth/google/callback?state=${state}&code=abc`)).toMatch(/login\?error=google_failed$/); // another browser
        expect(await error(`/auth/google/callback?state=${state}&code=abc`, cookie)).toMatch(/error=google_failed$/); // replay
        expect(await error(`/auth/google/callback?error=access_denied&state=${state}`, cookie)).toMatch(/error=google_cancelled$/);
        expect((await signIn({ googleId: "g5", email: "g5@auth.test", emailVerified: false })).location).toMatch(/error=google_unverified$/);
        expect(await prisma.user.count({ where: { email: "g5@auth.test" } })).toBe(0);
        google.profile = null; // Google rejects the code
        expect((await roundTrip()).callback.headers.get("location")).toMatch(/error=google_failed$/);
        expect((await post("/auth/google/exchange")).status).toBe(400);
    });

    it("says whether Google is set up", async () => {
        expect(await (await open("/auth/providers")).json()).toEqual({ google: true });
        google.enabled = false;
        expect(await (await open("/auth/providers")).json()).toEqual({ google: false });
        expect((await open("/auth/google")).headers.get("location")).toMatch(/error=google_unavailable$/);
    });
});
