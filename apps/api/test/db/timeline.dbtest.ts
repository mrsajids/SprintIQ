import { afterAll, beforeAll, describe, expect, it } from "vitest";
import prisma from "../../src/lib/prisma.js";
import { createWorkspace } from "../../src/services/workspace.service.js";
import { createProject } from "../../src/services/project.service.js";
import { createTask, updateTask } from "../../src/services/task.service.js";
import { createSprint } from "../../src/services/sprint.service.js";
import { createMilestone, deleteMilestone, listMilestones, updateMilestone } from "../../src/services/milestone.service.js";
import { addDependency, listDependencies, removeDependency } from "../../src/services/dependency.service.js";
import { getTimeline } from "../../src/services/timeline.service.js";

let owner: string, viewer: string, outsider: string, ws: string, project: string, otherWs: string;

beforeAll(async () => {
    owner = (await prisma.user.create({ data: { name: "tl", email: "tl@tl.test", passwordHash: "x" } })).id;
    viewer = (await prisma.user.create({ data: { name: "view", email: "view@tl.test", passwordHash: "x" } })).id;
    outsider = (await prisma.user.create({ data: { name: "out", email: "out@tl.test", passwordHash: "x" } })).id;
    ws = (await createWorkspace(owner, "TL WS")).id;
    const role = await prisma.role.findFirstOrThrow({ where: { workspaceId: ws, systemKey: "viewer" } });
    await prisma.workspaceMember.create({ data: { userId: viewer, workspaceId: ws, roleId: role.id } });
    project = (await createProject(owner, { workspaceId: ws, name: "TL P", key: "TL" })).id;
    otherWs = (await createWorkspace(outsider, "Other WS")).id;
});

afterAll(() => prisma.$disconnect());

describe("milestones", () => {
    it("creates, lists by date, completes, reopens and deletes; viewers read only", async () => {
        const late = await createMilestone(owner, project, { name: "GA", date: new Date("2027-03-01") });
        const early = await createMilestone(owner, project, { name: "Beta", date: new Date("2027-02-01") });
        expect((await listMilestones(viewer, project)).map((m) => m.name)).toEqual(["Beta", "GA"]);

        const done = await updateMilestone(owner, early.id, { completed: true });
        expect(done.completedAt).toBeInstanceOf(Date);
        expect((await updateMilestone(owner, early.id, { completed: false, name: "Beta 2" })).completedAt).toBeNull();

        await expect(createMilestone(viewer, project, { name: "x", date: new Date() })).rejects.toMatchObject({ status: 403 });
        await expect(updateMilestone(viewer, late.id, { name: "x" })).rejects.toMatchObject({ status: 403 });
        await expect(listMilestones(outsider, project)).rejects.toMatchObject({ status: 403 });
        await deleteMilestone(owner, late.id);
        await expect(deleteMilestone(owner, late.id)).rejects.toMatchObject({ status: 404 });
    });
});

describe("dependencies", () => {
    it("links both ways, lists both sides and logs on both issues", async () => {
        const a = await createTask(owner, project, { title: "a" });
        const b = await createTask(owner, project, { title: "b" });
        const c = await createTask(owner, project, { title: "c" });
        await addDependency(owner, b.id, { blockedBy: a.id }); // a blocks b
        await addDependency(owner, b.id, { blocks: c.id }); // b blocks c

        const deps = await listDependencies(viewer, b.id);
        expect(deps.blockedBy.map((d) => d.key)).toEqual([a.key]);
        expect(deps.blocks.map((d) => d.key)).toEqual([c.key]);
        const logA = await prisma.activity.findMany({ where: { taskId: a.id, field: "blocks" } });
        expect(logA.map((l) => l.toValue)).toEqual([b.key]);
    });

    it("refuses self links, duplicates, cycles, other workspaces and people without issue.edit", async () => {
        const [a, b, c] = await Promise.all(["x", "y", "z"].map((t) => createTask(owner, project, { title: t })));
        await addDependency(owner, b.id, { blockedBy: a.id });
        await addDependency(owner, c.id, { blockedBy: b.id });

        await expect(addDependency(owner, a.id, { blockedBy: a.id })).rejects.toMatchObject({ status: 400 });
        await expect(addDependency(owner, b.id, { blockedBy: a.id })).rejects.toMatchObject({ status: 409 });
        await expect(addDependency(owner, a.id, { blockedBy: c.id })).rejects.toMatchObject({ status: 409 }); // c -> a closes a->b->c
        await expect(addDependency(owner, a.id, { blockedBy: b.id })).rejects.toMatchObject({ status: 409 });
        await expect(addDependency(viewer, a.id, { blocks: c.id })).rejects.toMatchObject({ status: 403 });

        const foreignProject = (await createProject(outsider, { workspaceId: otherWs, name: "F", key: "FF" })).id;
        const foreign = await createTask(outsider, foreignProject, { title: "foreign" });
        await expect(addDependency(owner, a.id, { blockedBy: foreign.id })).rejects.toMatchObject({ status: 404 });
    });

    it("removes a link from either side, and only links that involve the issue", async () => {
        const [a, b, c] = await Promise.all(["p", "q", "r"].map((t) => createTask(owner, project, { title: t })));
        const dep = await addDependency(owner, b.id, { blockedBy: a.id });
        await expect(removeDependency(owner, c.id, dep.id)).rejects.toMatchObject({ status: 404 });
        await removeDependency(owner, a.id, dep.id);
        expect((await listDependencies(owner, b.id)).blockedBy).toEqual([]);
        // With the link gone, the reverse direction is allowed.
        await addDependency(owner, a.id, { blockedBy: b.id });
    });
});

describe("timeline", () => {
    it("returns top-level issues with dates and epics, milestones, links among them and dated sprints", async () => {
        const p = (await createProject(owner, { workspaceId: ws, name: "Gantt", key: "GT" })).id;
        const epicType = (await prisma.issueType.findFirstOrThrow({ where: { workspaceId: ws, level: "EPIC" } })).id;
        const subType = (await prisma.issueType.findFirstOrThrow({ where: { workspaceId: ws, level: "SUBTASK" } })).id;
        const epic = await createTask(owner, p, { title: "Epic", typeId: epicType });
        const a = await createTask(owner, p, { title: "a", epicId: epic.id, startDate: new Date("2027-01-04"), dueDate: new Date("2027-01-08") });
        const b = await createTask(owner, p, { title: "b" });
        await createTask(owner, p, { title: "sub", typeId: subType, parentId: a.id });
        await addDependency(owner, b.id, { blockedBy: a.id });
        await createMilestone(owner, p, { name: "M1", date: new Date("2027-01-15") });
        await createSprint(owner, p, {});

        const t = await getTimeline(viewer, p);
        expect(t.issues.map((i) => i.title).sort()).toEqual(["Epic", "a", "b"]);
        expect(t.issues.find((i) => i.id === a.id)).toMatchObject({ key: "GT-2", epicId: epic.id, type: { level: expect.any(String) } });
        expect(t.dependencies).toEqual([expect.objectContaining({ blockerId: a.id, blockedId: b.id })]);
        expect(t.milestones.map((m) => m.name)).toEqual(["M1"]);
        expect(t.sprints).toHaveLength(1);
        await expect(getTimeline(outsider, p)).rejects.toMatchObject({ status: 403 });
    });

    it("refuses a due date before the start date, on create and update", async () => {
        await expect(createTask(owner, project, { title: "bad", startDate: new Date("2027-01-10"), dueDate: new Date("2027-01-09") })).rejects.toMatchObject({ status: 400 });
        const t = await createTask(owner, project, { title: "ok", startDate: new Date("2027-01-10") });
        await expect(updateTask(owner, t.id, { dueDate: new Date("2027-01-01") })).rejects.toMatchObject({ status: 400 });
        await updateTask(owner, t.id, { startDate: new Date("2026-12-28"), dueDate: new Date("2027-01-01") });
    });
});
