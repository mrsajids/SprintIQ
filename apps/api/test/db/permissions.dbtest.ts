import { afterAll, beforeAll, describe, expect, it } from "vitest";
import prisma from "../../src/lib/prisma.js";
import { AppError } from "../../src/lib/errors.js";
import { createWorkspace } from "../../src/services/workspace.service.js";
import { createProject, updateProject } from "../../src/services/project.service.js";
import { createTask, deleteTask, getTask, updateTask } from "../../src/services/task.service.js";
import { addComment, deleteComment, editComment, listComments } from "../../src/services/comment.service.js";
import { createLabel, deleteLabel } from "../../src/services/comment.service.js";
import { moveTask } from "../../src/services/move.service.js";
import { createSprint, startSprint } from "../../src/services/sprint.service.js";
import { PERM, getMyPermissions, requirePermission } from "../../src/services/access.service.js";

const code = async (p: Promise<unknown>) => {
    try {
        await p;
        return 200;
    } catch (e) {
        if (e instanceof AppError) return e.status;
        throw e;
    }
};

let ws: string;
const u: Record<"owner" | "admin" | "member" | "member2" | "viewer" | "outsider", string> = {} as never;
const role: Record<string, string> = {};
let p1: string, p2: string;

beforeAll(async () => {
    for (const name of Object.keys({ owner: 1, admin: 1, member: 1, member2: 1, viewer: 1, outsider: 1 }) as (keyof typeof u)[]) {
        u[name] = (await prisma.user.create({ data: { name, email: `${name}@perm.test`, passwordHash: "x" } })).id;
    }
    ws = (await createWorkspace(u.owner, "Perm WS")).id;
    for (const r of await prisma.role.findMany({ where: { workspaceId: ws } })) role[r.systemKey!] = r.id;
    const join = (userId: string, key: string) => prisma.workspaceMember.create({ data: { userId, workspaceId: ws, roleId: role[key] } });
    await join(u.admin, "admin");
    await join(u.member, "member");
    await join(u.member2, "member");
    await join(u.viewer, "viewer");
    p1 = (await createProject(u.owner, { workspaceId: ws, name: "Perm One", key: "PA" })).id;
    p2 = (await createProject(u.owner, { workspaceId: ws, name: "Perm Two", key: "PB" })).id;
});

afterAll(() => prisma.$disconnect());

describe("workspace roles", () => {
    it("lets a viewer read but not change anything", async () => {
        const t = await createTask(u.owner, p1, { title: "read me" });
        expect(await code(getTask(u.viewer, t.id))).toBe(200);
        expect(await code(listComments(u.viewer, t.id))).toBe(200);
        expect(await code(createTask(u.viewer, p1, { title: "nope" }))).toBe(403);
        expect(await code(updateTask(u.viewer, t.id, { title: "nope" }))).toBe(403);
        expect(await code(moveTask(u.viewer, t.id, {}))).toBe(403);
        expect(await code(addComment(u.viewer, t.id, "hi"))).toBe(403);
        expect(await code(createSprint(u.viewer, p1, {}))).toBe(403);
    });

    it("lets a member do day-to-day work but not delete or manage the project", async () => {
        const t = await createTask(u.member, p1, { title: "mine" });
        expect(await code(updateTask(u.member, t.id, { title: "renamed" }))).toBe(200);
        expect(await code(addComment(u.member, t.id, "hello"))).toBe(200);
        const s = await createSprint(u.member, p1, {});
        expect(await code(startSprint(u.member, s.id, {}))).toBe(200);
        expect(await code(deleteTask(u.member, t.id))).toBe(403);
        expect(await code(updateProject(u.member, p1, { name: "Hijacked" }))).toBe(403);
        expect(await code(requirePermission(u.member, ws, PERM.projectCreate))).toBe(403);
    });

    it("gives admins project management and the owner everything", async () => {
        const t = await createTask(u.owner, p2, { title: "to delete" });
        expect(await code(updateProject(u.admin, p2, { name: "Perm Two!" }))).toBe(200);
        expect(await code(requirePermission(u.admin, ws, PERM.projectCreate))).toBe(200);
        expect(await code(deleteTask(u.admin, t.id))).toBe(200);
        expect(await code(requirePermission(u.admin, ws, "settings.billing" as never))).toBe(403);
        expect(await code(requirePermission(u.owner, ws, "settings.billing" as never))).toBe(200);
    });

    it("refuses people outside the workspace", async () => {
        const t = await createTask(u.owner, p1, { title: "private" });
        expect(await code(getTask(u.outsider, t.id))).toBe(403);
        expect(await code(createTask(u.outsider, p1, { title: "x" }))).toBe(403);
    });

    it("needs workflow.edit to delete labels", async () => {
        const label = await createLabel(ws, "perm-label", "#ff0000");
        expect(await code(deleteLabel(u.member, label.id))).toBe(403);
        expect(await code(deleteLabel(u.admin, label.id))).toBe(200);
    });
});

describe("comments", () => {
    it("lets authors change their own comments and admins delete any", async () => {
        const t = await createTask(u.owner, p1, { title: "discuss" });
        const c = await addComment(u.member, t.id, "first");
        expect(await code(editComment(u.member, c.id, "edited"))).toBe(200);
        expect(await code(editComment(u.member2, c.id, "mine now"))).toBe(403);
        expect(await code(deleteComment(u.member2, c.id))).toBe(403);
        expect(await code(editComment(u.admin, c.id, "admin edit"))).toBe(403);
        expect(await code(deleteComment(u.admin, c.id))).toBe(200);
    });
});

describe("project roles", () => {
    it("replace the workspace role inside that project only", async () => {
        // createProject already added everyone as a project member without a role.
        const setRole = (userId: string, roleId: string) =>
            prisma.projectMember.upsert({ where: { projectId_userId: { projectId: p1, userId } }, update: { roleId }, create: { projectId: p1, userId, roleId } });
        await setRole(u.viewer, role.member);
        await setRole(u.member2, role.viewer);
        expect(await code(createTask(u.viewer, p1, { title: "promoted" }))).toBe(200);
        expect(await code(createTask(u.viewer, p2, { title: "still a viewer here" }))).toBe(403);
        expect(await code(createTask(u.member2, p1, { title: "demoted" }))).toBe(403);
        expect(await code(createTask(u.member2, p2, { title: "fine here" }))).toBe(200);
    });

    it("are listed by getMyPermissions next to the workspace permissions", async () => {
        const mine = await getMyPermissions(u.viewer, ws);
        expect(mine.workspace).toEqual([]);
        expect(Object.keys(mine.projects)).toEqual([p1]);
        expect(mine.projects[p1]).toEqual(expect.arrayContaining(["issue.create", "issue.edit", "sprint.manage"]));
        expect((await getMyPermissions(u.owner, ws)).workspace).toContain("settings.billing");
    });
});
