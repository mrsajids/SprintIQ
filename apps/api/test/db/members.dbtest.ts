import { afterAll, beforeAll, describe, expect, it } from "vitest";
import prisma from "../../src/lib/prisma.js";
import { AppError } from "../../src/lib/errors.js";
import { createWorkspace } from "../../src/services/workspace.service.js";
import { createProject } from "../../src/services/project.service.js";
import { createTask } from "../../src/services/task.service.js";
import { listMembers, removeMember, updateMember } from "../../src/services/member.service.js";
import {
    acceptInvitation, createInvitation, listInvitations, previewInvitation, resendInvitation, revokeInvitation,
} from "../../src/services/invitation.service.js";

const code = async (p: Promise<unknown>) => {
    try {
        await p;
        return 200;
    } catch (e) {
        if (e instanceof AppError) return e.status;
        throw e;
    }
};

const names = ["owner", "admin", "member", "viewer", "newbie", "other", "leaver"] as const;
const u = {} as Record<(typeof names)[number], string>;
const role: Record<string, string> = {};
let ws: string, project: string;

beforeAll(async () => {
    for (const name of names) u[name] = (await prisma.user.create({ data: { name, email: `${name}@members.test`, passwordHash: "x" } })).id;
    ws = (await createWorkspace(u.owner, "Members WS")).id;
    for (const r of await prisma.role.findMany({ where: { workspaceId: ws } })) role[r.systemKey!] = r.id;
    for (const [name, key] of [["admin", "admin"], ["member", "member"], ["viewer", "viewer"], ["leaver", "member"]] as const) {
        await prisma.workspaceMember.create({ data: { userId: u[name], workspaceId: ws, roleId: role[key] } });
    }
    project = (await createProject(u.owner, { workspaceId: ws, name: "Members P", key: "MP" })).id;
});

afterAll(() => prisma.$disconnect());

describe("members", () => {
    it("lists members by role with their open work", async () => {
        await createTask(u.owner, project, { title: "for member", assigneeId: u.member, estimate: 3 });
        const list = await listMembers(ws);
        expect(list.map((m) => m.name).slice(0, 2)).toEqual(["owner", "admin"]);
        expect(list.find((m) => m.userId === u.member)).toMatchObject({ openIssues: 1, openPoints: 3, email: "member@members.test", role: { systemKey: "member" } });
    });

    it("needs member.manage to change roles; capacity can also be changed by yourself", async () => {
        expect(await code(updateMember(u.member, ws, u.viewer, { roleId: role.member }))).toBe(403);
        expect(await code(updateMember(u.member, ws, u.viewer, { capacity: 5 }))).toBe(403);
        expect((await updateMember(u.member, ws, u.member, { capacity: 12 })).capacity).toBe(12);
        expect((await updateMember(u.admin, ws, u.viewer, { roleId: role.member })).role.systemKey).toBe("member");
        await updateMember(u.admin, ws, u.viewer, { roleId: role.viewer });
    });

    it("keeps one owner: no demoting or removing them, transfer only by the owner", async () => {
        expect(await code(updateMember(u.admin, ws, u.owner, { roleId: role.admin }))).toBe(400);
        expect(await code(removeMember(u.admin, ws, u.owner))).toBe(400);
        expect(await code(removeMember(u.owner, ws, u.owner))).toBe(400);
        expect(await code(updateMember(u.admin, ws, u.admin, { roleId: role.owner }))).toBe(403);

        await updateMember(u.owner, ws, u.admin, { roleId: role.owner });
        const roles = Object.fromEntries((await listMembers(ws)).map((m) => [m.userId, m.role.systemKey]));
        expect(roles[u.admin]).toBe("owner");
        expect(roles[u.owner]).toBe("admin");
        await updateMember(u.admin, ws, u.owner, { roleId: role.owner }); // and back
    });

    it("removes a member, unassigning their open issues; anyone can leave", async () => {
        const t = await createTask(u.owner, project, { title: "leaver's", assigneeId: u.leaver });
        await prisma.project.update({ where: { id: project }, data: { leadId: u.leaver } });
        expect(await code(removeMember(u.member, ws, u.leaver))).toBe(403);
        expect(await removeMember(u.admin, ws, u.leaver)).toEqual({ removed: u.leaver, unassignedIssues: 1 });
        expect((await prisma.task.findUniqueOrThrow({ where: { id: t.id } })).assigneeId).toBeNull();
        expect((await prisma.project.findUniqueOrThrow({ where: { id: project } })).leadId).toBeNull();
        expect(await prisma.projectMember.count({ where: { userId: u.leaver } })).toBe(0);

        await prisma.workspaceMember.create({ data: { userId: u.leaver, workspaceId: ws, roleId: role.viewer } });
        expect(await code(removeMember(u.leaver, ws, u.leaver))).toBe(200);
    });
});

describe("invitations", () => {
    it("invites by email, previews by link and accepts once", async () => {
        const { invitation, token } = await createInvitation(u.member, ws, { email: " NEWBIE@members.test " });
        expect(invitation).toMatchObject({ email: "newbie@members.test", role: { id: role.member }, expired: false });
        expect(invitation).not.toHaveProperty("tokenHash");
        expect(await previewInvitation(token)).toMatchObject({ workspace: { id: ws }, role: { name: "Member" }, accepted: false });

        expect(await code(acceptInvitation(u.other, token))).toBe(403);
        expect(await acceptInvitation(u.newbie, token)).toMatchObject({ workspaceId: ws });
        expect(await prisma.projectMember.count({ where: { userId: u.newbie, projectId: project } })).toBe(1);
        expect(await code(acceptInvitation(u.newbie, token))).toBe(200); // already a member: harmless
        expect((await listInvitations(u.admin, ws)).some((i) => i.email === "newbie@members.test")).toBe(false);
    });

    it("limits who can invite and with which role", async () => {
        expect(await code(createInvitation(u.viewer, ws, { email: "a@x.test" }))).toBe(403);
        expect(await code(createInvitation(u.member, ws, { email: "a@x.test", roleId: role.admin }))).toBe(403);
        expect(await code(createInvitation(u.owner, ws, { email: "a@x.test", roleId: role.owner }))).toBe(400);
        expect(await code(createInvitation(u.admin, ws, { email: "member@members.test" }))).toBe(409);
        expect(await code(createInvitation(u.admin, ws, { email: "a@x.test", roleId: role.admin }))).toBe(200);
        expect(await code(listInvitations(u.viewer, ws))).toBe(403);
    });

    it("refreshes on re-invite and resend, so only the newest link works; revoke deletes", async () => {
        const first = await createInvitation(u.admin, ws, { email: "b@x.test" });
        const second = await createInvitation(u.admin, ws, { email: "b@x.test", roleId: role.viewer });
        expect(second.invitation.id).toBe(first.invitation.id);
        expect(second.invitation.role.id).toBe(role.viewer);
        expect(await code(previewInvitation(first.token))).toBe(404);
        const third = await resendInvitation(u.admin, first.invitation.id);
        expect(await code(previewInvitation(second.token))).toBe(404);
        expect(await code(previewInvitation(third.token))).toBe(200);
        expect(await code(revokeInvitation(u.viewer, first.invitation.id))).toBe(403);
        await revokeInvitation(u.admin, first.invitation.id);
        expect(await code(previewInvitation(third.token))).toBe(404);
    });

    it("refuses expired links", async () => {
        const { invitation, token } = await createInvitation(u.admin, ws, { email: "other@members.test" });
        await prisma.invitation.update({ where: { id: invitation.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
        expect((await previewInvitation(token)).expired).toBe(true);
        expect(await code(acceptInvitation(u.other, token))).toBe(410);
    });
});
