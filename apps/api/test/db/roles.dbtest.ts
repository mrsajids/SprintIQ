import { afterAll, beforeAll, describe, expect, it } from "vitest";
import prisma from "../../src/lib/prisma.js";
import { AppError } from "../../src/lib/errors.js";
import { createWorkspace } from "../../src/services/workspace.service.js";
import { createProject, updateProject } from "../../src/services/project.service.js";
import { createTask } from "../../src/services/task.service.js";
import { addComment } from "../../src/services/comment.service.js";
import { getPermissions } from "../../src/services/access.service.js";
import {
    createRole, deleteRole, listProjectMembers, listRoles, removeProjectMember, setProjectMember, updateRole,
} from "../../src/services/role.service.js";

const code = async (p: Promise<unknown>) => {
    try {
        await p;
        return 200;
    } catch (e) {
        if (e instanceof AppError) return e.status;
        throw e;
    }
};

const names = ["owner", "admin", "member", "viewer", "lead"] as const;
const u = {} as Record<(typeof names)[number], string>;
const role: Record<string, string> = {};
let ws: string, project: string;

beforeAll(async () => {
    for (const name of names) u[name] = (await prisma.user.create({ data: { name, email: `${name}@roles.test`, passwordHash: "x" } })).id;
    ws = (await createWorkspace(u.owner, "Roles WS")).id;
    for (const r of await prisma.role.findMany({ where: { workspaceId: ws } })) role[r.systemKey!] = r.id;
    for (const [name, key] of [["admin", "admin"], ["member", "member"], ["viewer", "viewer"], ["lead", "member"]] as const) {
        await prisma.workspaceMember.create({ data: { userId: u[name], workspaceId: ws, roleId: role[key] } });
    }
    project = (await createProject(u.owner, { workspaceId: ws, name: "Roles P", key: "RP" })).id;
});

afterAll(() => prisma.$disconnect());

describe("new permission keys", () => {
    it("are seeded in display order, with comment for members and project.edit for admins", async () => {
        const { permissions, roles } = await listRoles(ws);
        expect(permissions.map((p) => p.key)).toEqual([
            "project.create", "member.invite", "member.manage", "workflow.edit", "settings.billing",
            "project.edit", "project.delete", "issue.create", "issue.edit", "comment.create", "issue.delete", "sprint.manage",
        ]);
        const byKey = Object.fromEntries(roles.map((r) => [r.systemKey, r]));
        expect(byKey.member.permissions).toContain("comment.create");
        expect(byKey.member.permissions).not.toContain("project.edit");
        expect(byKey.admin.permissions).toEqual(expect.arrayContaining(["project.edit", "comment.create"]));
        expect(byKey.viewer.permissions).toEqual([]);
        expect(byKey.member.memberCount).toBe(2);
    });

    it("split project settings from archiving", async () => {
        const editor = await createRole(u.owner, ws, { name: "Editor", permissions: ["project.edit"] });
        await prisma.workspaceMember.update({ where: { userId_workspaceId: { userId: u.lead, workspaceId: ws } }, data: { roleId: editor.id } });
        expect(await code(updateProject(u.lead, project, { name: "Renamed" }))).toBe(200);
        expect(await code(updateProject(u.lead, project, { archived: true }))).toBe(403);
        expect(await code(updateProject(u.admin, project, { archived: false }))).toBe(200);
        await prisma.workspaceMember.update({ where: { userId_workspaceId: { userId: u.lead, workspaceId: ws } }, data: { roleId: role.member } });
        await deleteRole(u.owner, editor.id);
    });

    it("make commenting its own permission", async () => {
        const t = await createTask(u.owner, project, { title: "talk" });
        const commenter = await createRole(u.owner, ws, { name: "Commenter", permissions: ["comment.create"] });
        await prisma.workspaceMember.update({ where: { userId_workspaceId: { userId: u.viewer, workspaceId: ws } }, data: { roleId: commenter.id } });
        expect(await code(addComment(u.viewer, t.id, "I can talk"))).toBe(200);
        await prisma.workspaceMember.update({ where: { userId_workspaceId: { userId: u.viewer, workspaceId: ws } }, data: { roleId: role.viewer } });
        expect(await code(addComment(u.viewer, t.id, "not any more"))).toBe(403);
        await deleteRole(u.owner, commenter.id);
    });
});

describe("roles", () => {
    it("creates, edits and lists custom roles; needs member.manage", async () => {
        expect(await code(createRole(u.member, ws, { name: "Nope", permissions: [] }))).toBe(403);
        const qa = await createRole(u.admin, ws, { name: "QA", color: "#10b981", permissions: ["issue.edit", "comment.create", "issue.edit"] });
        expect(qa).toMatchObject({ name: "QA", builtIn: false, systemKey: null, memberCount: 0 });
        expect(qa.permissions.sort()).toEqual(["comment.create", "issue.edit"]);
        expect(await code(createRole(u.admin, ws, { name: "QA", permissions: [] }))).toBe(409);
        expect(await code(createRole(u.admin, ws, { name: "Bad", permissions: ["made.up"] }))).toBe(400);

        const updated = await updateRole(u.admin, qa.id, { name: "Quality", permissions: ["issue.create"] });
        expect(updated).toMatchObject({ name: "Quality", permissions: ["issue.create"] });
        expect((await listRoles(ws)).roles.at(-1)!.id).toBe(qa.id);
    });

    it("never lets anyone grant what they don't have, or touch Owner", async () => {
        expect(await code(createRole(u.admin, ws, { name: "Biller", permissions: ["settings.billing"] }))).toBe(403);
        expect(await code(updateRole(u.admin, role.admin, { permissions: ["settings.billing"] }))).toBe(403);
        expect(await code(updateRole(u.owner, role.owner, { permissions: [] }))).toBe(400);
        expect(await code(createRole(u.owner, ws, { name: "Biller", permissions: ["settings.billing"] }))).toBe(200);
        // Built-in roles other than Owner can change; keeping a permission you lack is fine.
        expect(await code(updateRole(u.admin, role.member, { description: "Does the work" }))).toBe(200);
    });

    it("deletes custom roles only, moving holders with reassignTo", async () => {
        expect(await code(deleteRole(u.owner, role.viewer))).toBe(400);
        const temp = await createRole(u.owner, ws, { name: "Temp", permissions: [] });
        await prisma.workspaceMember.update({ where: { userId_workspaceId: { userId: u.lead, workspaceId: ws } }, data: { roleId: temp.id } });
        expect(await code(deleteRole(u.owner, temp.id))).toBe(409);
        expect(await code(deleteRole(u.owner, temp.id, role.owner))).toBe(400);
        expect(await deleteRole(u.owner, temp.id, role.member)).toEqual({ deleted: temp.id, reassigned: 1 });
        expect((await getPermissions(u.lead, ws)).has("issue.edit")).toBe(true);
    });
});

describe("project members", () => {
    it("lists the team with workspace, project and effective roles", async () => {
        const team = await listProjectMembers(u.viewer, project);
        expect(team).toHaveLength(5);
        expect(team.find((m) => m.userId === u.member)).toMatchObject({ workspaceRole: { systemKey: "member" }, projectRole: null, effectiveRole: { systemKey: "member" } });
    });

    it("sets and clears project roles; needs project.edit and can't escalate", async () => {
        expect(await code(setProjectMember(u.member, project, u.viewer, role.member))).toBe(403);
        const row = await setProjectMember(u.admin, project, u.viewer, role.member);
        expect(row).toMatchObject({ projectRole: { systemKey: "member" }, effectiveRole: { systemKey: "member" } });
        expect((await getPermissions(u.viewer, ws, project)).has("issue.create")).toBe(true);

        expect(await code(setProjectMember(u.admin, project, u.viewer, role.owner))).toBe(400);
        expect(await code(setProjectMember(u.admin, project, u.owner, role.viewer))).toBe(400);

        // A project lead with project.edit (via a project role) can't hand out Admin there.
        await setProjectMember(u.owner, project, u.lead, (await createRole(u.owner, ws, { name: "Project lead", permissions: ["project.edit", "issue.edit"] })).id);
        expect(await code(setProjectMember(u.lead, project, u.member, role.admin))).toBe(403);
        expect(await code(setProjectMember(u.lead, project, u.member, role.viewer))).toBe(200);

        expect((await setProjectMember(u.admin, project, u.viewer, null)).projectRole).toBeNull();
        expect((await getPermissions(u.viewer, ws, project)).has("issue.create")).toBe(false);
    });

    it("removes and re-adds people; only workspace members can join", async () => {
        expect(await code(removeProjectMember(u.member, project, u.viewer))).toBe(403);
        expect(await removeProjectMember(u.admin, project, u.viewer)).toEqual({ removed: u.viewer });
        expect(await code(removeProjectMember(u.admin, project, u.viewer))).toBe(404);
        expect((await setProjectMember(u.admin, project, u.viewer, undefined)).projectRole).toBeNull();
        const outsider = (await prisma.user.create({ data: { name: "out", email: "out@roles.test", passwordHash: "x" } })).id;
        expect(await code(setProjectMember(u.admin, project, outsider, undefined))).toBe(400);
    });
});
