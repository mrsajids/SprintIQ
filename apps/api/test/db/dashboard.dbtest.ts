import { afterAll, beforeAll, describe, expect, it } from "vitest";
import prisma from "../../src/lib/prisma.js";
import { createWorkspace } from "../../src/services/workspace.service.js";
import { createProject, updateProject } from "../../src/services/project.service.js";
import { createTask, deleteTask, updateTask } from "../../src/services/task.service.js";
import { addComment } from "../../src/services/comment.service.js";
import { createSprint, startSprint } from "../../src/services/sprint.service.js";
import { getDashboard } from "../../src/services/dashboard.service.js";

const DAY = 86_400_000;
let user: string, other: string, ws: string, project: string;
let done: string, progress: string, review: string, epicType: string;

beforeAll(async () => {
    user = (await prisma.user.create({ data: { name: "dash", email: "dash@dash.test", passwordHash: "x" } })).id;
    other = (await prisma.user.create({ data: { name: "mate", email: "mate@dash.test", passwordHash: "x" } })).id;
    ws = (await createWorkspace(user, "Dash WS")).id;
    const member = await prisma.role.findFirstOrThrow({ where: { workspaceId: ws, systemKey: "member" } });
    await prisma.workspaceMember.create({ data: { userId: other, workspaceId: ws, roleId: member.id } });
    project = (await createProject(user, { workspaceId: ws, name: "Dash P", key: "DP" })).id;
    const status = (category: string) => prisma.workflowStatus.findFirstOrThrow({ where: { workflow: { workspaceId: ws }, category: category as never } });
    [done, progress, review] = [(await status("DONE")).id, (await status("IN_PROGRESS")).id, (await status("REVIEW")).id];
    epicType = (await prisma.issueType.findFirstOrThrow({ where: { workspaceId: ws, level: "EPIC" } })).id;
});

afterAll(() => prisma.$disconnect());

describe("dashboard", () => {
    it("counts open, in progress, overdue and recently done issues, leaving out epics and archived projects", async () => {
        await createTask(user, project, { title: "open" });
        await createTask(user, project, { title: "doing", statusId: progress });
        await createTask(user, project, { title: "reviewing", statusId: review });
        await createTask(user, project, { title: "late", dueDate: new Date(Date.now() - 3 * DAY) });
        await createTask(user, project, { title: "big epic", typeId: epicType });
        await createTask(user, project, { title: "shipped", statusId: done });
        const old = await createTask(user, project, { title: "shipped last week", statusId: done });
        await prisma.task.update({ where: { id: old.id }, data: { completedAt: new Date(Date.now() - 10 * DAY) } });

        const archived = await createProject(user, { workspaceId: ws, name: "Old", key: "OLD" });
        await createTask(user, archived.id, { title: "hidden" });
        await updateProject(user, archived.id, { archived: true });

        const { stats } = await getDashboard(ws);
        expect(stats).toEqual({ open: 4, inProgress: 2, overdue: 1, doneLast7: 1, donePrev7: 1 });
    });

    it("lists active sprints with points and progress", async () => {
        const s = await createSprint(user, project, {});
        await createTask(user, project, { title: "a", sprintId: s.id, estimate: 3 });
        await createTask(user, project, { title: "b", sprintId: s.id, estimate: 5, statusId: done });
        await startSprint(user, s.id, {});
        const { activeSprints } = await getDashboard(ws);
        expect(activeSprints).toHaveLength(1);
        expect(activeSprints[0]).toMatchObject({ id: s.id, issueCount: 2, doneCount: 1, points: 8, donePoints: 5, committedPoints: 8, project: { key: "DP" } });
    });

    it("shows recent activity, newest first, resolved to names, without field-by-field edits", async () => {
        const t = await createTask(user, project, { title: "feed me" });
        await updateTask(user, t.id, { title: "renamed" }); // UPDATED: not in the feed
        await updateTask(user, t.id, { assigneeId: other });
        await updateTask(user, t.id, { statusId: progress });
        await addComment(other, t.id, `On it @[dash](${user})`);
        const gone = await createTask(user, project, { title: "short-lived" });
        await deleteTask(user, gone.id);

        const { activity } = await getDashboard(ws);
        expect(activity.length).toBeLessThanOrEqual(20);
        // The deleted issue's own history went with it; the DELETED row keeps the record.
        expect(activity.map((a) => a.action).slice(0, 5)).toEqual(["DELETED", "COMMENTED", "STATUS_CHANGED", "ASSIGNED", "CREATED"]);
        expect(activity.some((a) => a.action === "UPDATED")).toBe(false);
        const [del, comment, status, assigned] = activity;
        expect(del.deleted).toMatchObject({ title: "short-lived" });
        expect(del.deleted!.key).toMatch(/^DP-\d+$/);
        expect(comment).toMatchObject({ excerpt: "On it @dash", actor: { id: other }, issue: { title: "renamed" } });
        expect(status.status).toMatchObject({ id: progress, category: "IN_PROGRESS" });
        expect(assigned.assignee).toMatchObject({ id: other, name: "mate" });
    });
});
