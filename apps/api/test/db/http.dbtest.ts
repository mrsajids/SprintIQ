// End-to-end over HTTP: the real Express app (routes, auth and workspace middleware,
// validation, controllers, error handler) on a random port, through the core flows.
// Needs Redis for refresh tokens, like the API itself; skipped with a note when Redis is down.
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Email } from "../../src/lib/mailer.js";
import app from "../../src/app.js";
import prisma from "../../src/lib/prisma.js";
import redis, { connectRedis } from "../../src/lib/redis.js";

const sent = vi.hoisted(() => [] as Email[]);
vi.mock("../../src/lib/mailer.js", () => ({
    canSendEmail: () => true,
    sendEmail: async (email: Email) => void sent.push(email),
}));

const redisUp = await connectRedis().then(() => true, () => false);
if (!redisUp) console.warn("[http.dbtest] Redis is not reachable: HTTP tests skipped");

let server: Server;
let base = "";

type Res = { status: number; body: any }; // eslint-disable-line @typescript-eslint/no-explicit-any
async function call(method: string, path: string, opts: { token?: string; body?: unknown } = {}): Promise<Res> {
    const r = await fetch(base + path, {
        method,
        headers: { "content-type": "application/json", ...(opts.token && { authorization: `Bearer ${opts.token}` }) },
        body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    });
    return { status: r.status, body: await r.json().catch(() => null) };
}
const get = (path: string, token?: string) => call("GET", path, { token });
const post = (path: string, body: unknown, token?: string) => call("POST", path, { token, body });
const patch = (path: string, body: unknown, token?: string) => call("PATCH", path, { token, body });

/** Signs up and follows the emailed link, which signs in. */
async function signup(name: string, email: string): Promise<Res> {
    await post("/auth/register", { name, email, password: "Secret123!" });
    const token = /#token=(\w+)/.exec(sent.at(-1)!.text)![1];
    return post("/auth/verify-email", { token });
}

beforeAll(async () => {
    if (!redisUp) return;
    // Email counters left by an earlier run.
    const counters = await redis.keys("auth:email-count:*@http.test");
    if (counters.length) await redis.del(counters);
    server = app.listen(0);
    await new Promise((r) => server.once("listening", r));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});

afterAll(async () => {
    if (server) await new Promise((r) => server.close(r));
    if (redis.isOpen) await redis.quit();
    await prisma.$disconnect();
});

describe.skipIf(!redisUp)("HTTP: auth", () => {
    it("registers, logs in, refreshes, logs out, and guards routes", async () => {
        expect((await get("/health")).body).toEqual({ status: "ok" });
        expect((await post("/auth/register", { name: "A", email: "not-an-email", password: "x" })).status).toBe(400);
        const reg = await signup("Ada", "Ada@Http.test");
        expect(reg.status).toBe(201);
        expect(reg.body.user.email).toBe("ada@http.test");

        expect((await post("/auth/login", { email: "ada@http.test", password: "wrong" })).status).toBe(401);
        expect((await post("/auth/login", {})).status).toBe(400);
        const login = await post("/auth/login", { email: "ADA@http.test", password: "Secret123!" });
        expect(login.status).toBe(200);
        const { accessToken, refreshToken } = login.body;

        expect((await get("/me/preferences")).status).toBe(401);
        expect((await get("/me/preferences", "not-a-jwt")).status).toBe(401);
        expect((await get("/me/preferences", accessToken)).status).toBe(200);
        const prefs = await patch("/me/preferences", { theme: "DARK", issueView: "PAGE" }, accessToken);
        expect(prefs.body).toMatchObject({ theme: "DARK", issueView: "PAGE" });
        expect((await patch("/me/preferences", { theme: "PINK" }, accessToken)).status).toBe(400);

        const refreshed = await post("/auth/refresh", { refreshToken });
        expect(refreshed.status).toBe(200);
        expect((await get("/me/preferences", refreshed.body.accessToken)).status).toBe(200);
        expect((await post("/auth/logout", { refreshToken })).status).toBe(200);
        expect((await post("/auth/refresh", { refreshToken })).status).toBe(401); // revoked
        expect((await get("/nope")).status).toBe(404);
    });
});

describe.skipIf(!redisUp)("HTTP: workspace, projects, issues, sprints, team", () => {
    let owner = "", member = "", ws = "", projectId = "", key = "";

    beforeAll(async () => {
        if (!redisUp) return;
        owner = (await signup("Owner", "owner@http.test")).body.accessToken;
        member = (await signup("Member", "member@http.test")).body.accessToken;
    });

    it("creates a workspace and reads its config", async () => {
        expect((await post("/workspaces", {}, owner)).status).toBe(400);
        const created = await post("/workspaces", { name: "HTTP WS" }, owner);
        expect(created.status).toBe(201);
        ws = created.body.id ?? created.body.workspace?.id;
        const list = await get("/workspaces", owner);
        expect(JSON.stringify(list.body)).toContain(ws);
        const config = await get(`/workspaces/${ws}/config`, owner);
        expect(config.body.workflows[0].statuses.length).toBeGreaterThan(3);
        expect((await get(`/workspaces/${ws}/config`, member)).status).toBe(403);
    });

    it("creates, updates, favourites and lists projects", async () => {
        expect((await post("/projects", { workspaceId: ws, name: "" }, owner)).status).toBe(400);
        expect((await post("/projects", { workspaceId: ws, name: "Bad", key: "1!" }, owner)).status).toBe(400);
        const created = await post("/projects", { workspaceId: ws, name: "Web Shop", key: "WEB" }, owner);
        expect(created.status).toBe(201);
        projectId = created.body.id;
        key = created.body.key;
        expect((await post("/projects", { workspaceId: ws, name: "Again", key: "WEB" }, owner)).status).toBe(409);
        expect((await patch(`/projects/${projectId}`, { description: "Storefront" }, owner)).body.description).toBe("Storefront");
        expect((await call("PUT", `/projects/${projectId}/favorite`, { token: owner })).status).toBeLessThan(300);
        const projects = await get(`/workspaces/${ws}/projects`, owner);
        const mine = (Array.isArray(projects.body) ? projects.body : projects.body.projects ?? projects.body.items).find((p: { id: string }) => p.id === projectId);
        expect(mine).toMatchObject({ key: "WEB" });
        expect((await call("DELETE", `/projects/${projectId}/favorite`, { token: owner })).status).toBeLessThan(300);
        expect((await get(`/projects/${projectId}`, owner)).status).toBe(200);
    });

    it("runs an issue through create, list, edit, move, comment, activity and delete", async () => {
        expect((await post(`/projects/${projectId}/tasks`, { title: "" }, owner)).status).toBe(400);
        const created = await post(`/projects/${projectId}/tasks`, { title: "Checkout button", estimate: 3 }, owner);
        expect(created.status).toBe(201);
        const issue = created.body;
        expect(issue.key).toBe(`${key}-1`);

        const list = await get(`/workspaces/${ws}/issues?q=checkout`, owner);
        expect(list.body.items.map((i: { id: string }) => i.id)).toContain(issue.id);
        expect((await get(`/workspaces/${ws}/issues/${issue.key}`, owner)).body.title).toBe("Checkout button");
        expect((await get(`/workspaces/${ws}/issues/NOPE-1`, owner)).status).toBe(404);

        const config = (await get(`/workspaces/${ws}/config`, owner)).body;
        const doing = config.workflows[0].statuses.find((s: { category: string }) => s.category === "IN_PROGRESS");
        expect((await patch(`/tasks/${issue.id}`, { title: "Checkout button v2", dueDate: "2027-02-01" }, owner)).body.title).toBe("Checkout button v2");
        expect((await patch(`/tasks/${issue.id}`, { estimate: "lots" }, owner)).status).toBe(400);
        expect((await patch(`/tasks/${issue.id}/move`, { statusId: doing.id }, owner)).status).toBe(200);
        expect((await patch(`/tasks/${issue.id}/move`, {}, owner)).status).toBe(400);

        expect((await post(`/tasks/${issue.id}/comments`, { body: "" }, owner)).status).toBe(400);
        expect((await post(`/tasks/${issue.id}/comments`, { body: "Looks good" }, owner)).status).toBe(201);
        expect((await get(`/tasks/${issue.id}/comments`, owner)).body).toHaveLength(1);
        const activity = (await get(`/tasks/${issue.id}/activity`, owner)).body;
        expect(activity.map((a: { action: string }) => a.action)).toEqual(expect.arrayContaining(["CREATED", "STATUS_CHANGED", "COMMENTED"]));

        expect((await call("DELETE", `/tasks/${issue.id}`, { token: owner })).status).toBe(204);
        expect((await get(`/workspaces/${ws}/issues/${issue.key}`, owner)).status).toBe(404);
    });

    it("plans, starts and completes a sprint", async () => {
        const sprint = (await post(`/projects/${projectId}/sprints`, {}, owner)).body;
        await post(`/projects/${projectId}/tasks`, { title: "In sprint", sprintId: sprint.id, estimate: 5 }, owner);
        expect((await post(`/projects/${projectId}/sprints`, { startDate: "2027-02-10", endDate: "2027-02-01" }, owner)).status).toBe(400);
        const started = await post(`/sprints/${sprint.id}/start`, {}, owner);
        expect(started.body).toMatchObject({ status: "ACTIVE", committedPoints: 5 });
        expect((await post(`/sprints/${sprint.id}/start`, {}, owner)).status).toBe(400);
        expect((await get(`/projects/${projectId}/reports/burndown`, owner)).body.committedPoints).toBe(5);
        const done = await post(`/sprints/${sprint.id}/complete`, { moveTo: "backlog" }, owner);
        expect(done.status).toBe(200);
        expect((await get(`/projects/${projectId}/sprints`, owner)).body[0].status).toBe("COMPLETED");
    });

    it("invites a member, who then works within their role", async () => {
        expect((await post(`/workspaces/${ws}/invitations`, { email: "nope" }, owner)).status).toBe(400);
        const invite = await post(`/workspaces/${ws}/invitations`, { email: "member@http.test" }, owner);
        expect(invite.status).toBe(201);
        expect((await get(`/invitations/token/${invite.body.token}`)).status).toBe(200);
        expect((await post(`/invitations/token/${invite.body.token}/accept`, {}, member)).status).toBe(200);

        expect((await get(`/workspaces/${ws}/config`, member)).status).toBe(200);
        const perms = (await get(`/workspaces/${ws}/permissions`, member)).body;
        expect(JSON.stringify(perms)).toContain("issue.create");
        expect((await post(`/projects/${projectId}/tasks`, { title: "From a member" }, member)).status).toBe(201);
        // Members can't change configuration or workspace settings (inviting is allowed for members by default).
        const config = (await get(`/workspaces/${ws}/config`, member)).body;
        expect((await patch(`/statuses/${config.workflows[0].statuses[0].id}`, { name: "Mine" }, member)).status).toBe(403);
        expect((await patch(`/workspaces/${ws}/settings`, { defaultSprintDays: 7 }, member)).status).toBe(403);
        expect((await post(`/workspaces/${ws}/invitations`, { email: "x@http.test" }, member)).status).toBe(201);
        // The owner can, and validation runs first.
        expect((await patch(`/statuses/${config.workflows[0].statuses[0].id}`, { color: "red" }, owner)).status).toBe(400);
        expect((await patch(`/workspaces/${ws}/settings`, {}, owner)).status).toBe(400);
        expect((await patch(`/workspaces/${ws}/settings`, { defaultSprintDays: 7 }, owner)).body.settings.defaultSprintDays).toBe(7);
    });

    it("notifies the assignee, and lists the dashboard", async () => {
        const config = (await get(`/workspaces/${ws}/config`, owner)).body;
        const memberId = config.members.find((m: { email: string }) => m.email === "member@http.test").id;
        await post(`/projects/${projectId}/tasks`, { title: "For you", assigneeId: memberId }, owner);
        expect((await get(`/workspaces/${ws}/notifications/unread-count`, member)).body.count).toBeGreaterThan(0);
        const list = (await get(`/workspaces/${ws}/notifications`, member)).body;
        expect(list.items[0].type).toBe("ASSIGNED");
        expect((await post(`/notifications/${list.items[0].id}/read`, {}, member)).status).toBe(200);
        expect((await post(`/workspaces/${ws}/notifications/read-all`, {}, member)).status).toBe(200);
        expect((await get(`/workspaces/${ws}/notifications/unread-count`, member)).body.count).toBe(0);
        expect((await get(`/workspaces/${ws}/dashboard`, owner)).body.stats.open).toBeGreaterThan(0);
    });
    it("manages roles, members and project members", async () => {
        const config = (await get(`/workspaces/${ws}/config`, owner)).body;
        const memberId = config.members.find((m: { email: string }) => m.email === "member@http.test").id;
        expect((await get(`/workspaces/${ws}/members`, member)).body.length).toBe(2);
        expect((await post(`/workspaces/${ws}/roles`, { name: "" }, owner)).status).toBe(400);
        const role = await post(`/workspaces/${ws}/roles`, { name: "Triage", permissions: ["issue.edit"] }, owner);
        expect(role.status).toBe(201);
        expect((await get(`/workspaces/${ws}/roles`, owner)).body.roles.map((r: { name: string }) => r.name)).toContain("Triage");
        expect((await patch(`/roles/${role.body.id}`, {}, owner)).status).toBe(400);
        expect((await patch(`/roles/${role.body.id}`, { description: "Sorts incoming bugs" }, owner)).status).toBe(200);
        expect((await patch(`/workspaces/${ws}/members/${memberId}`, { capacity: -1 }, owner)).status).toBe(400);
        expect((await patch(`/workspaces/${ws}/members/${memberId}`, { roleId: role.body.id, capacity: 12 }, owner)).status).toBe(200);

        expect((await get(`/projects/${projectId}/members`, owner)).status).toBe(200);
        expect((await patch(`/projects/${projectId}/members/${memberId}`, { roleId: null }, owner)).status).toBe(200);
        const viewerRole = config.roles.find((r: { systemKey: string }) => r.systemKey === "viewer");
        expect((await patch(`/projects/${projectId}/members/${memberId}`, { roleId: viewerRole.id }, owner)).status).toBe(200);
        // A viewer role in this project overrides Triage's issue.edit here.
        expect((await post(`/projects/${projectId}/tasks`, { title: "Blocked" }, member)).status).toBe(403);
        expect((await call("DELETE", `/roles/${role.body.id}`, { token: owner, body: {} })).status).toBe(409); // still assigned
        const memberRole = config.roles.find((r: { systemKey: string }) => r.systemKey === "member");
        expect((await call("DELETE", `/roles/${role.body.id}`, { token: owner, body: { reassignTo: memberRole.id } })).status).toBe(200);
    });

    it("milestones, dependencies, timeline, config edits and archiving over HTTP", async () => {
        const a = (await post(`/projects/${projectId}/tasks`, { title: "API", startDate: "2027-03-01", dueDate: "2027-03-05" }, owner)).body;
        const b = (await post(`/projects/${projectId}/tasks`, { title: "UI" }, owner)).body;
        expect((await post(`/tasks/${b.id}/dependencies`, { blockedBy: a.id, blocks: a.id }, owner)).status).toBe(400);
        const dep = await post(`/tasks/${b.id}/dependencies`, { blockedBy: a.id }, owner);
        expect(dep.status).toBe(201);
        expect((await post(`/tasks/${a.id}/dependencies`, { blockedBy: b.id }, owner)).status).toBe(409);
        expect((await get(`/tasks/${b.id}/dependencies`, owner)).body.blockedBy[0].key).toBe(a.key);
        expect((await post(`/projects/${projectId}/milestones`, { name: "Launch" }, owner)).status).toBe(400);
        const ms = await post(`/projects/${projectId}/milestones`, { name: "Launch", date: "2027-03-10" }, owner);
        expect((await patch(`/milestones/${ms.body.id}`, { completed: true }, owner)).body.completedAt).toBeTruthy();
        const t = (await get(`/projects/${projectId}/timeline`, owner)).body;
        expect(t.dependencies).toHaveLength(1);
        expect((await get(`/projects/${projectId}/milestones`, owner)).body).toHaveLength(1);
        expect((await call("DELETE", `/tasks/${b.id}/dependencies/${dep.body.id}`, { token: owner })).status).toBe(200);
        expect((await call("DELETE", `/milestones/${ms.body.id}`, { token: owner })).status).toBe(200);
        expect((await get(`/projects/${projectId}/reports/velocity`, owner)).body.sprints).toHaveLength(1);
        expect((await get(`/projects/${projectId}/reports/breakdown`, owner)).body.total).toBeGreaterThan(0);

        const config = (await get(`/workspaces/${ws}/config`, owner)).body;
        const wf = config.workflows[0];
        const st = await post(`/workflows/${wf.id}/statuses`, { name: "QA", category: "REVIEW", color: "#336699" }, owner);
        expect(st.status).toBe(201);
        expect((await call("PUT", `/workflows/${wf.id}/statuses/order`, { token: owner, body: { ids: [st.body.id, ...wf.statuses.map((x: { id: string }) => x.id)] } })).status).toBe(200);
        expect((await call("PUT", `/workflows/${wf.id}/transitions`, { token: owner, body: { transitions: [] } })).status).toBe(200);
        expect((await get(`/workflows/${wf.id}/transitions`, owner)).body).toEqual([]);
        expect((await call("DELETE", `/statuses/${st.body.id}`, { token: owner })).status).toBe(200);
        const type = await post(`/workspaces/${ws}/issue-types`, { name: "Chore", icon: "wrench", color: "#777777", level: "STANDARD" }, owner);
        expect((await patch(`/issue-types/${type.body.id}`, { color: "#888888" }, owner)).status).toBe(200);
        expect((await call("PUT", `/workspaces/${ws}/issue-types/order`, { token: owner, body: { ids: [type.body.id] } })).status).toBe(400);
        expect((await call("DELETE", `/issue-types/${type.body.id}`, { token: owner })).status).toBe(200);
        const prio = await post(`/workspaces/${ws}/priorities`, { name: "Someday", color: "#999999" }, owner);
        expect((await patch(`/priorities/${prio.body.id}`, { isDefault: true }, owner)).status).toBe(200);
        expect((await call("PUT", `/workspaces/${ws}/priorities/order`, { token: owner, body: { ids: [...config.priorities.map((x: { id: string }) => x.id), prio.body.id] } })).status).toBe(200);
        expect((await call("DELETE", `/priorities/${prio.body.id}`, { token: owner, body: { moveTo: null } })).status).toBe(200);
        const label = await post(`/workspaces/${ws}/labels`, { name: "infra", color: "#123456" }, owner);
        expect((await patch(`/labels/${label.body.id}`, { name: "platform" }, owner)).body.name).toBe("platform");
        expect((await get(`/workspaces/${ws}/labels`, owner)).body.map((l: { name: string }) => l.name)).toContain("platform");

        // Archiving together with an edit needs both project.delete and project.edit; the owner has both.
        expect((await patch(`/projects/${projectId}`, { archived: true, name: "Web Shop (old)" }, owner)).body.name).toBe("Web Shop (old)");
        const active = (await get(`/workspaces/${ws}/projects`, owner)).body;
        const all = (await get(`/workspaces/${ws}/projects?archived=true`, owner)).body;
        const ids = (x: unknown) => JSON.stringify(x);
        expect(ids(active)).not.toContain(projectId);
        expect(ids(all)).toContain(projectId);
    });
});

