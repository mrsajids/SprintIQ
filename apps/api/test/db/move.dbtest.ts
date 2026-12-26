import { beforeAll, afterAll, describe, expect, it } from "vitest";
import prisma from "../../src/lib/prisma.js";
import { AppError } from "../../src/lib/errors.js";
import { MAX_RANK_LENGTH } from "../../src/lib/rank.js";
import { createWorkspace } from "../../src/services/workspace.service.js";
import { createProject } from "../../src/services/project.service.js";
import { createTask } from "../../src/services/task.service.js";
import { moveTask } from "../../src/services/move.service.js";
import { listTaskActivity } from "../../src/services/activity.service.js";
import type { CreateTaskData } from "../../src/schemas/task.schemas.js";

let user: string, projectId: string, workflowId: string;
const status = {} as Record<"todo" | "progress" | "review" | "done", string>;
const type = {} as Record<"story" | "subtask" | "epic", string>;

const code = async (p: Promise<unknown>) => {
    try {
        await p;
        return 200;
    } catch (e) {
        if (e instanceof AppError) return e.status;
        throw e;
    }
};
const order = async (ids: string[]) =>
    (await prisma.task.findMany({ where: { id: { in: ids } }, orderBy: [{ rank: "asc" }, { id: "asc" }], select: { id: true } })).map((t) => t.id);
const issue = (title: string, extra: Partial<CreateTaskData> = {}) =>
    createTask(user, projectId, { title, ...extra });

beforeAll(async () => {
    user = (await prisma.user.create({ data: { name: "mover", email: "mover@test.dev", passwordHash: "x" } })).id;
    const ws = (await createWorkspace(user, "Move WS")).id;
    const project = await createProject(user, { workspaceId: ws, name: "Moves", key: "MOV" });
    projectId = project.id;
    workflowId = project.workflowId;
    for (const s of await prisma.workflowStatus.findMany({ where: { workflowId } })) {
        const key = ({ "To Do": "todo", "In Progress": "progress", "In Review": "review", Done: "done" } as const)[s.name as "Done"];
        if (key) status[key] = s.id;
    }
    for (const t of await prisma.issueType.findMany({ where: { workspaceId: ws } })) {
        const key = ({ Story: "story", Subtask: "subtask", Epic: "epic" } as const)[t.name as "Story"];
        if (key) type[key] = t.id;
    }
});

afterAll(() => prisma.$disconnect());

describe("position", () => {
    it("reorders, moves to the top and to the bottom", async () => {
        const [a, b, c] = [await issue("A"), await issue("B"), await issue("C")];
        await moveTask(user, c.id, { beforeId: a.id, afterId: b.id });
        expect(await order([a.id, b.id, c.id])).toEqual([a.id, c.id, b.id]);
        await moveTask(user, b.id, { beforeId: null, afterId: a.id });
        expect(await order([a.id, b.id, c.id])).toEqual([b.id, a.id, c.id]);
        await moveTask(user, b.id, { beforeId: c.id, afterId: null });
        expect(await order([a.id, b.id, c.id])).toEqual([a.id, c.id, b.id]);
    });

    it("rejects stale or foreign neighbours", async () => {
        const [a, b, c] = [await issue("S1"), await issue("S2"), await issue("S3")];
        expect(await code(moveTask(user, c.id, { beforeId: b.id, afterId: a.id }))).toBe(409);
        expect(await code(moveTask(user, c.id, { beforeId: c.id }))).toBe(400);
        expect(await code(moveTask(user, c.id, { beforeId: "nope" }))).toBe(400);
    });

    it("rebalances once ranks grow too long, keeping the order", async () => {
        const first = await issue("Head");
        const ids = [first.id];
        let top = first.id;
        let rebalanced = false;
        for (let i = 0; i < 400 && !rebalanced; i++) {
            const next = await issue(`Top ${i}`);
            const r = await moveTask(user, next.id, { beforeId: null, afterId: top });
            rebalanced = r.rebalanced;
            ids.unshift(next.id);
            top = next.id;
        }
        expect(rebalanced).toBe(true);
        expect(await order(ids)).toEqual(ids);
        const ranks = await prisma.task.findMany({ where: { projectId }, select: { rank: true } });
        expect(Math.max(...ranks.map((r) => r.rank.length))).toBeLessThanOrEqual(MAX_RANK_LENGTH);
    });
});

describe("status", () => {
    it("changes status, sets completedAt and logs it", async () => {
        const i = await issue("Finish me");
        const r = await moveTask(user, i.id, { statusId: status.done });
        expect(r.issue.statusCategory).toBe("DONE");
        expect(r.issue.completedAt).not.toBeNull();
        expect((await listTaskActivity(i.id)).some((a) => a.action === "STATUS_CHANGED" && a.toValue === status.done)).toBe(true);
    });

    it("enforces workflow transitions when a status has any", async () => {
        await prisma.workflowTransition.create({ data: { workflowId, fromStatusId: status.todo, toStatusId: status.progress } });
        const i = await issue("Strict");
        expect(await code(moveTask(user, i.id, { statusId: status.done }))).toBe(400);
        expect(await code(moveTask(user, i.id, { statusId: status.progress }))).toBe(200);
        // In Progress has no transitions defined, so any move from it is allowed.
        expect(await code(moveTask(user, i.id, { statusId: status.done }))).toBe(200);
        await prisma.workflowTransition.deleteMany({ where: { workflowId } });
    });

    it("warns, without blocking, when a column goes over its limit", async () => {
        await prisma.workflowStatus.update({ where: { id: status.review }, data: { wipLimit: 1 } });
        const sprint = await prisma.sprint.create({ data: { projectId, name: "WIP sprint", status: "ACTIVE" } });
        const [x, y] = [await issue("W1", { sprintId: sprint.id }), await issue("W2", { sprintId: sprint.id })];
        expect((await moveTask(user, x.id, { statusId: status.review })).warnings).toEqual([]);
        const r = await moveTask(user, y.id, { statusId: status.review });
        expect(r.issue.statusId).toBe(status.review);
        expect(r.warnings).toEqual([expect.objectContaining({ type: "WIP_LIMIT", limit: 1, count: 2 })]);
        await prisma.workflowStatus.update({ where: { id: status.review }, data: { wipLimit: null } });
    });
});

describe("sprint", () => {
    it("moves an issue and its subtasks into a sprint and back", async () => {
        const sprint = await prisma.sprint.create({ data: { projectId, name: "Sprint 1" } });
        const story = await issue("Plan me", { typeId: type.story });
        const sub = await issue("Part", { typeId: type.subtask, parentId: story.id });
        const r = await moveTask(user, story.id, { sprintId: sprint.id });
        expect(r.issue.sprintId).toBe(sprint.id);
        expect((await prisma.task.findUniqueOrThrow({ where: { id: sub.id } })).sprintId).toBe(sprint.id);
        await moveTask(user, story.id, { sprintId: null });
        expect((await prisma.task.findUniqueOrThrow({ where: { id: sub.id } })).sprintId).toBeNull();
        expect(await code(moveTask(user, sub.id, { sprintId: sprint.id }))).toBe(400);
    });

    it("refuses epics, completed sprints and other projects' sprints", async () => {
        const epic = await issue("Big", { typeId: type.epic });
        const done = await prisma.sprint.create({ data: { projectId, name: "Old", status: "COMPLETED" } });
        const other = await createProject(user, { workspaceId: (await prisma.project.findUniqueOrThrow({ where: { id: projectId } })).workspaceId, name: "Other", key: "OTH" });
        const foreign = await prisma.sprint.create({ data: { projectId: other.id, name: "Theirs" } });
        const story = await issue("Normal");
        expect(await code(moveTask(user, epic.id, { sprintId: done.id }))).toBe(400);
        expect(await code(moveTask(user, story.id, { sprintId: done.id }))).toBe(400);
        expect(await code(moveTask(user, story.id, { sprintId: foreign.id }))).toBe(400);
    });

    it("serialises concurrent moves in one project without errors", async () => {
        const items = await Promise.all(Array.from({ length: 10 }, (_, i) => issue(`C${i}`)));
        const anchor = await issue("Anchor");
        const results = await Promise.all(items.map((it) => moveTask(user, it.id, { beforeId: anchor.id, afterId: null, statusId: status.progress })));
        expect(results.every((r) => r.issue.statusId === status.progress)).toBe(true);
        const after = await order([anchor.id, ...items.map((i) => i.id)]);
        expect(after[0]).toBe(anchor.id);
    });
});
