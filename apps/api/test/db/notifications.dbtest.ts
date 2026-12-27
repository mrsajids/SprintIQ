import { afterAll, beforeAll, describe, expect, it } from "vitest";
import prisma from "../../src/lib/prisma.js";
import { AppError } from "../../src/lib/errors.js";
import { createWorkspace } from "../../src/services/workspace.service.js";
import { createProject } from "../../src/services/project.service.js";
import { createTask, updateTask } from "../../src/services/task.service.js";
import { addComment } from "../../src/services/comment.service.js";
import { moveTask } from "../../src/services/move.service.js";
import { completeSprint, createSprint, startSprint } from "../../src/services/sprint.service.js";
import { listNotifications, markAllRead, markRead, mentionedIds, plainText, unreadCount } from "../../src/services/notification.service.js";

const code = async (p: Promise<unknown>) => {
    try {
        await p;
        return 200;
    } catch (e) {
        if (e instanceof AppError) return e.status;
        throw e;
    }
};

const names = ["ana", "ben", "cai", "dev", "eve"] as const;
const u = {} as Record<(typeof names)[number], string>;
let ws: string, ws2: string, project: string, doneStatus: string, progressStatus: string;

/** Notifications for a user in the main workspace, oldest first, as `TYPE` or `TYPE:ISSUE`. */
const inbox = async (userId: string) =>
    (await prisma.notification.findMany({ where: { recipientId: userId, activity: { workspaceId: ws } }, orderBy: { createdAt: "asc" }, include: { activity: true } }))
        .map((n) => n.type);
const clear = () => prisma.notification.deleteMany({});

beforeAll(async () => {
    for (const name of names) u[name] = (await prisma.user.create({ data: { name, email: `${name}@notify.test`, passwordHash: "x" } })).id;
    ws = (await createWorkspace(u.ana, "Notify WS")).id;
    ws2 = (await createWorkspace(u.ben, "Other WS")).id;
    const member = await prisma.role.findFirstOrThrow({ where: { workspaceId: ws, systemKey: "member" } });
    for (const name of ["ben", "cai", "dev"] as const) await prisma.workspaceMember.create({ data: { userId: u[name], workspaceId: ws, roleId: member.id } });
    project = (await createProject(u.ana, { workspaceId: ws, name: "Notify P", key: "NP" })).id;
    doneStatus = (await prisma.workflowStatus.findFirstOrThrow({ where: { workflow: { workspaceId: ws }, category: "DONE" } })).id;
    progressStatus = (await prisma.workflowStatus.findFirstOrThrow({ where: { workflow: { workspaceId: ws }, category: "IN_PROGRESS" } })).id;
});

afterAll(() => prisma.$disconnect());

describe("mentions", () => {
    it("parses @[Name](id) tokens and renders them as @Name", () => {
        const body = "Hey @[Ben Ito](cmabc1234567890) and @[Cai](cmxyz1234567890), also @[Ben Ito](cmabc1234567890)";
        expect(mentionedIds(body)).toEqual(["cmabc1234567890", "cmxyz1234567890"]);
        expect(plainText(body)).toBe("Hey @Ben Ito and @Cai, also @Ben Ito");
    });
});

describe("who gets notified", () => {
    it("tells the assignee when an issue is created for them or reassigned, never the actor", async () => {
        await clear();
        const t = await createTask(u.ana, project, { title: "for ben", assigneeId: u.ben });
        expect(await inbox(u.ben)).toEqual(["ASSIGNED"]);
        await updateTask(u.ana, t.id, { assigneeId: u.cai });
        expect(await inbox(u.cai)).toEqual(["ASSIGNED"]);
        await updateTask(u.dev, t.id, { assigneeId: u.dev }); // self-assign
        expect(await inbox(u.dev)).toEqual([]);
        expect(await inbox(u.ana)).toEqual([]);
    });

    it("tells the reporter and assignee about status changes, from the detail or the board", async () => {
        await clear();
        const t = await createTask(u.ana, project, { title: "moving", assigneeId: u.ben });
        await clear();
        await updateTask(u.cai, t.id, { statusId: progressStatus });
        expect(await inbox(u.ana)).toEqual(["STATUS_CHANGED"]);
        expect(await inbox(u.ben)).toEqual(["STATUS_CHANGED"]);
        await moveTask(u.ben, t.id, { statusId: doneStatus });
        expect(await inbox(u.ana)).toEqual(["STATUS_CHANGED", "STATUS_CHANGED"]);
        expect(await inbox(u.ben)).toEqual(["STATUS_CHANGED"]); // not for his own move
        expect(await inbox(u.cai)).toEqual([]);
    });

    it("sends MENTION to people mentioned and COMMENT to the assignee, reporter and earlier commenters", async () => {
        await clear();
        const t = await createTask(u.ana, project, { title: "discuss", assigneeId: u.ben });
        await addComment(u.dev, t.id, "first thoughts");
        await clear();
        await addComment(u.cai, t.id, `@[ben](${u.ben}) can you check? cc @[eve](${u.eve})`);
        expect(await inbox(u.ben)).toEqual(["MENTION"]); // mention wins over the plain comment notice
        expect(await inbox(u.ana)).toEqual(["COMMENT"]);
        expect(await inbox(u.dev)).toEqual(["COMMENT"]);
        expect(await inbox(u.cai)).toEqual([]);
        expect(await prisma.notification.count({ where: { recipientId: u.eve } })).toBe(0); // not a member
    });

    it("tells everyone with work in a sprint when it starts and ends, including moved issues", async () => {
        await clear();
        const s = await createSprint(u.ana, project, {});
        await createTask(u.ana, project, { title: "s1", assigneeId: u.ben, sprintId: s.id, statusId: doneStatus });
        await createTask(u.ana, project, { title: "s2", assigneeId: u.cai, sprintId: s.id });
        await clear();
        await startSprint(u.ana, s.id, {});
        expect(await inbox(u.ben)).toEqual(["SPRINT"]);
        expect(await inbox(u.cai)).toEqual(["SPRINT"]);
        await completeSprint(u.ana, s.id, { moveTo: "backlog" });
        expect(await inbox(u.cai)).toEqual(["SPRINT", "SPRINT"]); // s2 moved to the backlog
        expect(await inbox(u.ben)).toEqual(["SPRINT", "SPRINT"]);
        expect(await inbox(u.dev)).toEqual([]);
    });
});

describe("reading", () => {
    it("lists newest first with issue, status, excerpt and sprint details", async () => {
        await clear();
        const t = await createTask(u.ana, project, { title: "listed", assigneeId: u.ben });
        await updateTask(u.ana, t.id, { statusId: progressStatus });
        await addComment(u.ana, t.id, `Over to you @[ben](${u.ben})`);
        const { items, nextCursor } = await listNotifications(u.ben, ws, {});
        expect(nextCursor).toBeNull();
        expect(items.map((i) => i.type)).toEqual(["MENTION", "STATUS_CHANGED", "ASSIGNED"]);
        expect(items[0]).toMatchObject({ excerpt: "Over to you @ben", actor: { id: u.ana }, readAt: null });
        expect(items[1].status).toMatchObject({ id: progressStatus, category: "IN_PROGRESS" });
        expect(items[2].issue).toMatchObject({ id: t.id, title: "listed" });
        expect(items[2].issue!.key).toMatch(/^NP-\d+$/);
    });

    it("pages, filters unread, counts, and marks read only your own, per workspace", async () => {
        const all = (await listNotifications(u.ben, ws, {})).items;
        const first = await listNotifications(u.ben, ws, { limit: 2 });
        expect(first.items).toHaveLength(2);
        const rest = await listNotifications(u.ben, ws, { limit: 2, cursor: first.nextCursor! });
        expect([...first.items, ...rest.items].map((i) => i.id)).toEqual(all.map((i) => i.id));

        expect((await unreadCount(u.ben, ws)).count).toBe(3);
        expect(await code(markRead(u.cai, all[0].id))).toBe(404);
        await markRead(u.ben, all[0].id);
        expect(await code(markRead(u.ben, all[0].id))).toBe(200); // again: harmless
        expect((await listNotifications(u.ben, ws, { unread: true })).items).toHaveLength(2);

        // Ben's own workspace keeps its notifications when he reads all in this one.
        const other = await prisma.project.create({ data: { workspaceId: ws2, name: "Theirs", key: "TH", workflowId: (await prisma.workflow.findFirstOrThrow({ where: { workspaceId: ws2 } })).id, createdById: u.ben } });
        await prisma.workspaceMember.create({ data: { userId: u.ana, workspaceId: ws2, roleId: (await prisma.role.findFirstOrThrow({ where: { workspaceId: ws2, systemKey: "member" } })).id } });
        await createTask(u.ana, other.id, { title: "elsewhere", assigneeId: u.ben });
        expect(await markAllRead(u.ben, ws)).toEqual({ read: 2 });
        expect((await unreadCount(u.ben, ws)).count).toBe(0);
        expect((await unreadCount(u.ben, ws2)).count).toBe(1);
    });
});
