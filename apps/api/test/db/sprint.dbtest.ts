import { afterAll, beforeAll, describe, expect, it } from "vitest";
import prisma from "../../src/lib/prisma.js";
import { AppError } from "../../src/lib/errors.js";
import { createWorkspace } from "../../src/services/workspace.service.js";
import { createProject } from "../../src/services/project.service.js";
import { createTask } from "../../src/services/task.service.js";
import {
    completeSprint, createSprint, deleteSprint, getProjectSprints, startSprint, updateSprint,
} from "../../src/services/sprint.service.js";
import { completeSprintSchema } from "../../src/schemas/sprint.schemas.js";

const DAY = 86_400_000;
let user: string, ws: string;
let doneStatus: string, subtaskType: string;

const code = async (p: Promise<unknown>) => {
    try {
        await p;
        return 200;
    } catch (e) {
        if (e instanceof AppError) return e.status;
        throw e;
    }
};
let n = 0;
/** A fresh project per test keeps "one active sprint" and counters independent. */
const newProject = async () => createProject(user, { workspaceId: ws, name: `Sprints ${++n}`, key: `SP${n}` });

beforeAll(async () => {
    user = (await prisma.user.create({ data: { name: "planner", email: "planner@test.dev", passwordHash: "x" } })).id;
    ws = (await createWorkspace(user, "Sprint WS")).id;
    await prisma.workspaceSetting.update({ where: { workspaceId: ws }, data: { defaultSprintDays: 10 } });
    doneStatus = (await prisma.workflowStatus.findFirstOrThrow({ where: { workflow: { workspaceId: ws }, category: "DONE" } })).id;
    subtaskType = (await prisma.issueType.findFirstOrThrow({ where: { workspaceId: ws, level: "SUBTASK" } })).id;
});

afterAll(() => prisma.$disconnect());

describe("create and list", () => {
    it("names and dates sprints from the project and the workspace's sprint length", async () => {
        const p = await newProject();
        const s1 = await createSprint(user, p.id, {});
        expect(s1.name).toBe(`${p.key} Sprint 1`);
        expect(s1.status).toBe("PLANNED");
        expect(s1.endDate!.getTime() - s1.startDate!.getTime()).toBe(10 * DAY);
        const s2 = await createSprint(user, p.id, { name: "Custom" });
        expect(s2.name).toBe("Custom");
        expect(s2.startDate!.getTime()).toBe(s1.endDate!.getTime() + DAY);
    });

    it("lists active, then planned, then completed, with counts and points", async () => {
        const p = await newProject();
        const planned = await createSprint(user, p.id, {});
        const active = await createSprint(user, p.id, {});
        await createTask(user, p.id, { title: "A", estimate: 3, sprintId: active.id });
        const b = await createTask(user, p.id, { title: "B", estimate: 5, sprintId: active.id, statusId: doneStatus });
        await createTask(user, p.id, { title: "sub of B", typeId: subtaskType, parentId: b.id, estimate: 8, sprintId: active.id });
        await startSprint(user, active.id, {});
        const list = await getProjectSprints(user, p.id);
        expect(list.map((s) => s.id)).toEqual([active.id, planned.id]);
        expect(list[0]).toMatchObject({ issueCount: 2, doneCount: 1, points: 8, donePoints: 5, committedPoints: 8 });
    });
});

describe("start", () => {
    it("snapshots committed points and allows one active sprint per project", async () => {
        const p = await newProject();
        const [s1, s2] = [await createSprint(user, p.id, {}), await createSprint(user, p.id, {})];
        await createTask(user, p.id, { title: "x", estimate: 2, sprintId: s1.id });
        await createTask(user, p.id, { title: "y", estimate: 3, sprintId: s1.id });
        const started = await startSprint(user, s1.id, { goal: "Ship it" });
        expect(started).toMatchObject({ status: "ACTIVE", committedPoints: 5, goal: "Ship it" });
        expect(await code(startSprint(user, s2.id, {}))).toBe(409);
        expect(await code(startSprint(user, s1.id, {}))).toBe(400);
        const log = await prisma.activity.findFirst({ where: { projectId: p.id, action: "SPRINT_STARTED" } });
        expect(log?.toValue).toBe(s1.id);
    });

    it("lets the classic app create an active sprint, with the same one-active rule", async () => {
        const p = await newProject();
        expect((await createSprint(user, p.id, { status: "ACTIVE" })).status).toBe("ACTIVE");
        expect(await code(createSprint(user, p.id, { status: "ACTIVE" }))).toBe(409);
    });
});

describe("complete", () => {
    async function activeSprintWithWork() {
        const p = await newProject();
        const s = await createSprint(user, p.id, {});
        const done = await createTask(user, p.id, { title: "done", sprintId: s.id, statusId: doneStatus });
        const open = await createTask(user, p.id, { title: "open", sprintId: s.id });
        const sub = await createTask(user, p.id, { title: "open sub", typeId: subtaskType, parentId: open.id, sprintId: s.id });
        await startSprint(user, s.id, {});
        return { p, s, done, open, sub };
    }
    const sprintOf = async (id: string) => (await prisma.task.findUniqueOrThrow({ where: { id } })).sprintId;

    it("moves unfinished issues and their subtasks to the backlog", async () => {
        const { s, done, open, sub } = await activeSprintWithWork();
        const r = await completeSprint(user, s.id, completeSprintSchema.parse({ moveTo: "backlog" }));
        expect(r).toMatchObject({ moved: 1, movedTo: null });
        expect(r.sprint.status).toBe("COMPLETED");
        expect(r.sprint.completedAt).not.toBeNull();
        expect([await sprintOf(done.id), await sprintOf(open.id), await sprintOf(sub.id)]).toEqual([s.id, null, null]);
        expect(await prisma.activity.count({ where: { taskId: open.id, action: "MOVED_TO_SPRINT" } })).toBe(1);
        expect(await code(completeSprint(user, s.id, { moveTo: "backlog" }))).toBe(400);
    });

    it("moves them to the next planned sprint, creating one when there is none", async () => {
        const a = await activeSprintWithWork();
        const r = await completeSprint(user, a.s.id, { moveTo: "next" });
        expect(r.movedTo).not.toBeNull();
        const created = await prisma.sprint.findUniqueOrThrow({ where: { id: r.movedTo! } });
        expect(created).toMatchObject({ status: "PLANNED", name: `${a.p.key} Sprint 2` });
        expect(await sprintOf(a.sub.id)).toBe(created.id);

        const b = await activeSprintWithWork();
        const next = await createSprint(user, b.p.id, { name: "Already planned" });
        expect((await completeSprint(user, b.s.id, { moveTo: "next" })).movedTo).toBe(next.id);
    });

    it("moves them to a chosen planned sprint of the same project only", async () => {
        const a = await activeSprintWithWork();
        const other = await newProject();
        const foreign = await createSprint(user, other.id, {});
        expect(await code(completeSprint(user, a.s.id, { moveTo: foreign.id }))).toBe(400);
        const mine = await createSprint(user, a.p.id, {});
        expect((await completeSprint(user, a.s.id, { moveTo: mine.id })).movedTo).toBe(mine.id);
    });
});

describe("update and delete", () => {
    it("deletes only planned sprints, sending their issues to the backlog", async () => {
        const p = await newProject();
        const s = await createSprint(user, p.id, {});
        const t = await createTask(user, p.id, { title: "t", sprintId: s.id });
        expect(await deleteSprint(user, s.id)).toMatchObject({ movedToBacklog: 1 });
        expect((await prisma.task.findUniqueOrThrow({ where: { id: t.id } })).sprintId).toBeNull();
        const active = await createSprint(user, p.id, {});
        await startSprint(user, active.id, {});
        expect(await code(deleteSprint(user, active.id))).toBe(400);
    });

    it("validates dates on update", async () => {
        const p = await newProject();
        const s = await createSprint(user, p.id, {});
        expect(await code(updateSprint(user, s.id, { endDate: new Date(s.startDate!.getTime() - DAY) }))).toBe(400);
        expect((await updateSprint(user, s.id, { name: "Renamed" })).name).toBe("Renamed");
        await startSprint(user, s.id, {});
        expect(await code(updateSprint(user, s.id, { endDate: null }))).toBe(400);
        await completeSprint(user, s.id, { moveTo: "backlog" });
        expect(await code(updateSprint(user, s.id, { startDate: new Date() }))).toBe(400);
    });
});
