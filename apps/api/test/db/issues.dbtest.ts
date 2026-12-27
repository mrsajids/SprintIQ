import { afterAll, beforeAll, describe, expect, it } from "vitest";
import prisma from "../../src/lib/prisma.js";
import { AppError } from "../../src/lib/errors.js";
import { createWorkspace } from "../../src/services/workspace.service.js";
import { createProject } from "../../src/services/project.service.js";
import { createTask, deleteTask, getTaskByKey, listIssues, updateTask } from "../../src/services/task.service.js";
import { addComment } from "../../src/services/comment.service.js";
import { listTaskActivity } from "../../src/services/activity.service.js";
import { listIssuesSchema } from "../../src/schemas/task.schemas.js";

let owner: string, mate: string, outsider: string;
let ws: string, projectId: string, otherProjectId: string;
const t = {} as Record<"task" | "story" | "bug" | "epic" | "subtask", string>;
const p = {} as Record<"Urgent" | "Low", string>;
let label: string;

const list = (query: Record<string, string>) => listIssues(owner, ws, listIssuesSchema.parse(query));
const status = async (promise: Promise<unknown>) => {
    try {
        await promise;
        return 200;
    } catch (error) {
        if (error instanceof AppError) return error.status;
        throw error;
    }
};

beforeAll(async () => {
    const user = (name: string) => prisma.user.create({ data: { name, email: `${name}@test.dev`, passwordHash: "x" } });
    [owner, mate, outsider] = (await Promise.all([user("owner"), user("mate"), user("outsider")])).map((u) => u.id);
    ws = (await createWorkspace(owner, "Test WS")).id;
    const memberRole = await prisma.role.findFirstOrThrow({ where: { workspaceId: ws, systemKey: "member" } });
    await prisma.workspaceMember.create({ data: { workspaceId: ws, userId: mate, roleId: memberRole.id } });
    await createWorkspace(outsider, "Elsewhere");
    projectId = (await createProject(owner, { workspaceId: ws, name: "Alpha", key: "ALP" })).id;
    otherProjectId = (await createProject(owner, { workspaceId: ws, name: "Beta", key: "BET" })).id;

    for (const type of await prisma.issueType.findMany({ where: { workspaceId: ws } })) {
        t[type.name.toLowerCase() as keyof typeof t] = type.id;
    }
    for (const pr of await prisma.priority.findMany({ where: { workspaceId: ws } })) p[pr.name as keyof typeof p] = pr.id;
    label = (await prisma.label.create({ data: { workspaceId: ws, name: "backend", color: "#14b8a6" } })).id;
});

afterAll(() => prisma.$disconnect());

describe("issue numbering", () => {
    it("gives 25 concurrent creates unique, gap-free numbers", async () => {
        const created = await Promise.all(
            Array.from({ length: 25 }, (_, i) => createTask(owner, otherProjectId, { title: `Parallel ${i}` })),
        );
        const numbers = created.map((c) => c.number).sort((a, b) => a - b);
        expect(numbers).toEqual(Array.from({ length: 25 }, (_, i) => i + 1));
        expect(new Set(created.map((c) => c.rank)).size).toBe(25);
        const project = await prisma.project.findUniqueOrThrow({ where: { id: otherProjectId } });
        expect(project.issueCounter).toBe(25);
    });

    it("applies defaults: Task type, initial status, default priority", async () => {
        const issue = await createTask(owner, projectId, { title: "Defaults" });
        expect(issue.key).toBe("ALP-1");
        expect(issue.type.name).toBe("Task");
        expect(issue.statusName).toBe("To Do");
        expect(issue.priority?.name).toBe("Medium");
    });
});

describe("filters", () => {
    beforeAll(async () => {
        await createTask(owner, projectId, { title: "Login bug on Safari", typeId: t.bug, priorityId: p.Urgent, assigneeId: mate, labelIds: [label] });
        await createTask(owner, projectId, { title: "Write onboarding copy", typeId: t.story, priorityId: null });
        await createTask(owner, projectId, { title: "Refactor auth", priorityId: p.Low, assigneeId: owner, labelIds: [label] });
    });

    it("filters by project", async () => {
        expect((await list({ projectId })).total).toBe(4);
        expect((await list({ projectId: otherProjectId })).total).toBe(25);
    });
    it("filters by type, priority (incl. none), assignee (me / none) and label", async () => {
        expect((await list({ projectId, typeId: t.bug })).items.map((i) => i.title)).toEqual(["Login bug on Safari"]);
        expect((await list({ projectId, priorityId: "none" })).items.map((i) => i.title)).toEqual(["Write onboarding copy"]);
        expect((await list({ projectId, priorityId: `${p.Urgent},${p.Low}` })).total).toBe(2);
        expect((await list({ projectId, assigneeId: "me" })).items.map((i) => i.title)).toEqual(["Refactor auth"]);
        expect((await list({ projectId, assigneeId: "none" })).total).toBe(2);
        expect((await list({ labelId: label })).total).toBe(2);
    });
    it("searches title text and issue keys", async () => {
        expect((await list({ q: "safari" })).items[0].title).toBe("Login bug on Safari");
        expect((await list({ q: "alp-3" })).items.map((i) => i.key)).toEqual(["ALP-3"]);
    });
    it("filters by status category", async () => {
        expect((await list({ projectId, statusCategory: "todo" })).total).toBe(4);
        expect((await list({ projectId, statusCategory: "DONE" })).total).toBe(0);
    });
    it("pages with a cursor without repeats", async () => {
        const seen = new Set<string>();
        let cursor: string | undefined;
        do {
            const page = await list({ projectId: otherProjectId, limit: "10", ...(cursor && { cursor }) });
            page.items.forEach((i) => seen.add(i.id));
            cursor = page.nextCursor ?? undefined;
        } while (cursor);
        expect(seen.size).toBe(25);
    });
    it("never returns another workspace's issues", async () => {
        const elsewhere = (await prisma.workspace.findFirstOrThrow({ where: { name: "Elsewhere" } })).id;
        const other = await createProject(outsider, { workspaceId: elsewhere, name: "Secret", key: "SEC" });
        await createTask(outsider, other.id, { title: "Login secret" });
        expect((await list({ q: "login" })).items.map((i) => i.title)).toEqual(["Login bug on Safari"]);
        expect(await status(createTask(owner, other.id, { title: "x" }))).toBe(403);
    });
});

describe("hierarchy, updates and delete", () => {
    it("enforces subtask and epic rules", async () => {
        const story = await createTask(owner, projectId, { title: "Story", typeId: t.story });
        const epic = await createTask(owner, projectId, { title: "Epic", typeId: t.epic });
        expect(await status(createTask(owner, projectId, { title: "Orphan", typeId: t.subtask }))).toBe(400);
        expect(await status(createTask(owner, projectId, { title: "Task w/ parent", parentId: story.id }))).toBe(400);
        expect(await status(createTask(owner, projectId, { title: "Epic in epic", typeId: t.epic, epicId: epic.id }))).toBe(400);
        expect(await status(createTask(owner, projectId, { title: "Not an epic", epicId: story.id }))).toBe(400);

        const sub = await createTask(owner, projectId, { title: "Sub", typeId: t.subtask, parentId: story.id });
        expect(await status(createTask(owner, projectId, { title: "Sub-sub", typeId: t.subtask, parentId: sub.id }))).toBe(400);
        await updateTask(owner, story.id, { epicId: epic.id });

        const detail = await getTaskByKey(ws, story.key);
        expect(detail.subtasks.map((s) => s.title)).toEqual(["Sub"]);
        expect(detail.epic?.key).toBe(epic.key);
        expect((await getTaskByKey(ws, epic.key)).children.map((c) => c.id)).toEqual([story.id]);
        expect(await status(updateTask(owner, epic.id, { typeId: t.task }))).toBe(400);
        expect(await status(updateTask(owner, story.id, { typeId: t.subtask, parentId: epic.id }))).toBe(400);
    });

    it("logs one activity row per changed field, skipping unchanged values", async () => {
        const issue = await createTask(owner, projectId, { title: "Track me" });
        const inProgress = await prisma.workflowStatus.findFirstOrThrow({ where: { category: "IN_PROGRESS", workflow: { workspaceId: ws } } });
        await updateTask(owner, issue.id, { title: "Track me", assigneeId: mate, statusId: inProgress.id, labelIds: [label] });
        await addComment(mate, issue.id, "On it");
        const rows = await listTaskActivity(issue.id);
        expect(rows.map((r) => r.action).sort()).toEqual(["ASSIGNED", "COMMENTED", "CREATED", "STATUS_CHANGED", "UPDATED"]);
        expect(rows.find((r) => r.action === "ASSIGNED")?.toValue).toBe(mate);
        expect(rows.find((r) => r.field === "labels")?.toValue).toBe("backend");
    });

    it("rejects ids from elsewhere", async () => {
        const issue = await createTask(owner, projectId, { title: "Guarded" });
        const foreignStatus = await prisma.workflowStatus.findFirstOrThrow({ where: { workflow: { workspace: { name: "Elsewhere" } } } });
        expect(await status(updateTask(owner, issue.id, { statusId: foreignStatus.id }))).toBe(400);
        expect(await status(updateTask(owner, issue.id, { assigneeId: outsider }))).toBe(400);
        expect(await status(updateTask(outsider, issue.id, { title: "hijack" }))).toBe(403);
    });

    it("deletes an issue with its subtasks and records it at project level", async () => {
        const parent = await createTask(owner, projectId, { title: "Doomed", typeId: t.story });
        const sub = await createTask(owner, projectId, { title: "Doomed sub", typeId: t.subtask, parentId: parent.id });
        await deleteTask(owner, parent.id);
        expect(await prisma.task.count({ where: { id: { in: [parent.id, sub.id] } } })).toBe(0);
        const log = await prisma.activity.findFirst({ where: { projectId, action: "DELETED" } });
        expect(log?.fromValue).toBe(parent.key);
    });
});
