import { afterAll, beforeAll, describe, expect, it } from "vitest";
import prisma from "../../src/lib/prisma.js";
import { createWorkspace } from "../../src/services/workspace.service.js";
import { createProject } from "../../src/services/project.service.js";
import { createTask, updateTask } from "../../src/services/task.service.js";
import { completeSprint, createSprint, startSprint } from "../../src/services/sprint.service.js";
import { getBreakdown, getBurndown, getVelocity } from "../../src/services/report.service.js";

const DAY = 86_400_000;
let user: string, outsider: string, ws: string, project: string, done: string, progress: string;

const today = () => {
    const d = new Date();
    d.setUTCHours(0, 0, 0, 0);
    return d.getTime();
};
/** Move the latest activity row of a task (matching where) to a given time. */
async function backdate(taskId: string, where: object, at: number) {
    const row = await prisma.activity.findFirstOrThrow({ where: { taskId, ...where }, orderBy: { createdAt: "desc" } });
    await prisma.activity.update({ where: { id: row.id }, data: { createdAt: new Date(at) } });
}

beforeAll(async () => {
    user = (await prisma.user.create({ data: { name: "rep", email: "rep@rep.test", passwordHash: "x" } })).id;
    outsider = (await prisma.user.create({ data: { name: "out", email: "out@rep.test", passwordHash: "x" } })).id;
    ws = (await createWorkspace(user, "Rep WS")).id;
    project = (await createProject(user, { workspaceId: ws, name: "Rep P", key: "RP" })).id;
    const status = (category: string) => prisma.workflowStatus.findFirstOrThrow({ where: { workflow: { workspaceId: ws }, category: category as never } });
    [done, progress] = [(await status("DONE")).id, (await status("IN_PROGRESS")).id];
});

afterAll(() => prisma.$disconnect());

describe("reports", () => {
    it("refuses people outside the workspace", async () => {
        await expect(getVelocity(outsider, project)).rejects.toMatchObject({ status: 403 });
    });

    it("returns no burndown without an active sprint", async () => {
        expect(await getBurndown(user, project)).toBeNull();
    });

    it("rebuilds the burndown from status changes and issues added mid-sprint", async () => {
        const start = today() - 3 * DAY;
        const s = await createSprint(user, project, {});
        const a = await createTask(user, project, { title: "a", sprintId: s.id, estimate: 3 });
        const b = await createTask(user, project, { title: "b", sprintId: s.id, estimate: 5 });
        const c = await createTask(user, project, { title: "c", estimate: 2 });
        await prisma.task.updateMany({ where: { id: { in: [a.id, b.id, c.id] } }, data: { createdAt: new Date(start - DAY) } });
        await startSprint(user, s.id, { startDate: new Date(start), endDate: new Date(start + 6 * DAY) });

        await updateTask(user, b.id, { statusId: done });
        await backdate(b.id, { action: "STATUS_CHANGED" }, start + DAY + 12 * 3600_000);
        await updateTask(user, c.id, { sprintId: s.id });
        await backdate(c.id, { field: "sprintId" }, start + 2 * DAY + 12 * 3600_000);

        const r = (await getBurndown(user, project))!;
        expect(r.committedPoints).toBe(8);
        expect(r.points).toHaveLength(7);
        expect(r.points.map((p) => p.remaining)).toEqual([8, 3, 5, 5, null, null, null]);
        expect(r.points[0].ideal).toBe(8);
        expect(r.points[6].ideal).toBe(0);
    });

    it("reports velocity from completed sprints, committed against finished", async () => {
        const active = await prisma.sprint.findFirstOrThrow({ where: { projectId: project, status: "ACTIVE" } });
        await completeSprint(user, active.id, { moveTo: "backlog" });
        const v = await getVelocity(user, project);
        expect(v.sprints).toHaveLength(1);
        expect(v.sprints[0]).toMatchObject({ id: active.id, committed: 8, completed: 5 });
        expect(v.average).toBe(5);

        // A completed sprint keeps its burndown; the unfinished issues left it at completion.
        const r = (await getBurndown(user, project, active.id))!;
        expect(r.points.slice(0, 4).map((p) => p.remaining)).toEqual([8, 3, 5, 5]);
    });

    it("breaks open issues down by status, type, priority and assignee", async () => {
        await createTask(user, project, { title: "doing", statusId: progress, estimate: 1, assigneeId: user });
        const r = await getBreakdown(user, project);
        expect(r.total).toBe(3); // a, c, doing (b is done)
        expect(r.points).toBe(6);
        expect(r.status.reduce((n, g) => n + g.count, 0)).toBe(3);
        expect(r.assignee[0]).toMatchObject({ name: "Unassigned", count: 2, points: 5 });
        expect(r.assignee[1]).toMatchObject({ id: user, count: 1, points: 1 });
    });
});
