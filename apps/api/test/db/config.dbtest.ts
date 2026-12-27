import { afterAll, beforeAll, describe, expect, it } from "vitest";
import prisma from "../../src/lib/prisma.js";
import { createWorkspace } from "../../src/services/workspace.service.js";
import { createProject } from "../../src/services/project.service.js";
import { createTask, updateTask } from "../../src/services/task.service.js";
import { moveTask } from "../../src/services/move.service.js";
import * as config from "../../src/services/config.service.js";

let owner: string, member: string, ws: string, project: string, workflow: string;
const statuses = () => prisma.workflowStatus.findMany({ where: { workflowId: workflow }, orderBy: { position: "asc" } });
const byCategory = async (c: string) => (await statuses()).find((s) => s.category === c)!;

beforeAll(async () => {
    owner = (await prisma.user.create({ data: { name: "cfg", email: "cfg@cfg.test", passwordHash: "x" } })).id;
    member = (await prisma.user.create({ data: { name: "mem", email: "mem@cfg.test", passwordHash: "x" } })).id;
    ws = (await createWorkspace(owner, "Cfg WS")).id;
    const role = await prisma.role.findFirstOrThrow({ where: { workspaceId: ws, systemKey: "member" } });
    await prisma.workspaceMember.create({ data: { userId: member, workspaceId: ws, roleId: role.id } });
    project = (await createProject(owner, { workspaceId: ws, name: "Cfg P", key: "CF" })).id;
    workflow = (await prisma.workflow.findFirstOrThrow({ where: { workspaceId: ws, isDefault: true } })).id;
});

afterAll(() => prisma.$disconnect());

describe("statuses", () => {
    it("adds, renames, reorders and sets the initial status; members cannot", async () => {
        const qa = await config.createStatus(owner, workflow, { name: "QA", category: "REVIEW", color: "#123456", wipLimit: 3 });
        expect(qa.position).toBe((await statuses()).length - 1);
        await expect(config.createStatus(owner, workflow, { name: "QA", category: "REVIEW", color: "#123456" })).rejects.toMatchObject({ status: 409 });
        await expect(config.createStatus(member, workflow, { name: "X", category: "TODO", color: "#123456" })).rejects.toMatchObject({ status: 403 });

        await config.updateStatus(owner, qa.id, { name: "Testing", wipLimit: null, isInitial: true });
        const all = await statuses();
        expect(all.filter((s) => s.isInitial).map((s) => s.id)).toEqual([qa.id]);
        expect(all.find((s) => s.id === qa.id)).toMatchObject({ name: "Testing", wipLimit: null });

        const reversed = all.map((s) => s.id).reverse();
        expect((await config.reorderStatuses(owner, workflow, reversed)).map((s) => s.id)).toEqual(reversed);
        await expect(config.reorderStatuses(owner, workflow, reversed.slice(1))).rejects.toMatchObject({ status: 400 });
    });

    it("keeps To Do, In Progress and Done, and moves issues off a deleted status", async () => {
        const done = await byCategory("DONE");
        await expect(config.updateStatus(owner, done.id, { category: "REVIEW" })).rejects.toMatchObject({ status: 400 });
        await expect(config.deleteStatus(owner, done.id)).rejects.toMatchObject({ status: 400 });

        const extra = await config.createStatus(owner, workflow, { name: "Parked", category: "TODO", color: "#654321" });
        const t = await createTask(owner, project, { title: "parked", statusId: extra.id });
        await expect(config.deleteStatus(owner, extra.id)).rejects.toMatchObject({ status: 400 }); // has issues, no moveTo
        const r = await config.deleteStatus(owner, extra.id, done.id);
        expect(r.moved).toBe(1);
        const after = await prisma.task.findUniqueOrThrow({ where: { id: t.id } });
        expect(after.statusId).toBe(done.id);
        expect(after.completedAt).toBeInstanceOf(Date); // moved into Done
    });

    it("a category change keeps completion dates in step", async () => {
        const s = await config.createStatus(owner, workflow, { name: "Shipped", category: "DONE", color: "#00aa00" });
        const t = await createTask(owner, project, { title: "ship", statusId: s.id });
        expect((await prisma.task.findUniqueOrThrow({ where: { id: t.id } })).completedAt).toBeInstanceOf(Date);
        await config.updateStatus(owner, s.id, { category: "REVIEW" });
        expect((await prisma.task.findUniqueOrThrow({ where: { id: t.id } })).completedAt).toBeNull();
    });

    it("allowed moves apply to issue edits and board moves; an empty set allows anything", async () => {
        const todo = await byCategory("TODO"), doing = await byCategory("IN_PROGRESS"), done = await byCategory("DONE");
        await expect(config.setTransitions(owner, workflow, { transitions: [{ from: todo.id, to: "nope" }] })).rejects.toMatchObject({ status: 400 });
        await config.setTransitions(owner, workflow, { transitions: [{ from: todo.id, to: doing.id }, { from: todo.id, to: doing.id }] });
        expect(await config.getTransitions(member, workflow)).toEqual([{ from: todo.id, to: doing.id }]);

        const t = await createTask(owner, project, { title: "flow", statusId: todo.id });
        await expect(updateTask(owner, t.id, { statusId: done.id })).rejects.toMatchObject({ status: 400 });
        await expect(moveTask(owner, t.id, { statusId: done.id })).rejects.toMatchObject({ status: 400 });
        await updateTask(owner, t.id, { statusId: doing.id });
        await updateTask(owner, t.id, { statusId: done.id }); // In Progress has no rules: anything goes

        await config.setTransitions(owner, workflow, { transitions: [] });
        expect(await config.getTransitions(owner, workflow)).toEqual([]);
    });
});

describe("issue types", () => {
    it("adds, edits, reorders, moves the default; guards levels and deletes", async () => {
        const chore = await config.createIssueType(ws, { name: "Chore", icon: "wrench", color: "#888888", level: "STANDARD" });
        await expect(config.createIssueType(ws, { name: "Chore", icon: "wrench", color: "#888888", level: "STANDARD" })).rejects.toMatchObject({ status: 409 });
        const epic = await prisma.issueType.findFirstOrThrow({ where: { workspaceId: ws, level: "EPIC" } });
        await expect(config.updateIssueType(owner, epic.id, { isDefault: true })).rejects.toMatchObject({ status: 400 });

        await config.updateIssueType(owner, chore.id, { isDefault: true, color: "#999999" });
        expect((await prisma.issueType.findMany({ where: { workspaceId: ws, isDefault: true } })).map((t) => t.id)).toEqual([chore.id]);
        await expect(config.deleteIssueType(owner, chore.id)).rejects.toMatchObject({ status: 400 }); // default

        const used = (await prisma.issueType.findFirstOrThrow({ where: { workspaceId: ws, level: "STANDARD", isDefault: false, name: { not: "Chore" } } }));
        const t = await createTask(owner, project, { title: "typed", typeId: used.id });
        await expect(config.updateIssueType(owner, used.id, { level: "EPIC" })).rejects.toMatchObject({ status: 409 });
        await expect(config.deleteIssueType(owner, used.id, epic.id)).rejects.toMatchObject({ status: 400 }); // other level
        await config.deleteIssueType(owner, used.id, chore.id);
        expect((await prisma.task.findUniqueOrThrow({ where: { id: t.id } })).typeId).toBe(chore.id);

        const ids = (await prisma.issueType.findMany({ where: { workspaceId: ws }, orderBy: { position: "asc" } })).map((x) => x.id).reverse();
        expect((await config.reorderIssueTypes(ws, ids)).map((x) => x.id)).toEqual(ids);
        await expect(config.updateIssueType(member, chore.id, { name: "x" })).rejects.toMatchObject({ status: 403 });
    });
});

describe("priorities, labels and settings", () => {
    it("priorities: add, default on and off, delete moving issues or clearing them", async () => {
        const p = await config.createPriority(ws, { name: "Someday", color: "#aaaaaa" });
        await config.updatePriority(owner, p.id, { isDefault: true });
        expect((await prisma.priority.findMany({ where: { workspaceId: ws, isDefault: true } })).map((x) => x.id)).toEqual([p.id]);
        const t = await createTask(owner, project, { title: "prio" });
        expect(t.priorityId).toBe(p.id);
        await config.updatePriority(owner, p.id, { isDefault: false });
        expect(await prisma.priority.count({ where: { workspaceId: ws, isDefault: true } })).toBe(0);

        const other = await prisma.priority.findFirstOrThrow({ where: { workspaceId: ws, id: { not: p.id } } });
        await config.deletePriority(owner, p.id, other.id);
        expect((await prisma.task.findUniqueOrThrow({ where: { id: t.id } })).priorityId).toBe(other.id);
        await config.deletePriority(owner, other.id, null);
        expect((await prisma.task.findUniqueOrThrow({ where: { id: t.id } })).priorityId).toBeNull();
    });

    it("labels rename with a clash check; settings save", async () => {
        const a = await prisma.label.create({ data: { workspaceId: ws, name: "alpha", color: "#111111" } });
        await prisma.label.create({ data: { workspaceId: ws, name: "beta", color: "#222222" } });
        expect((await config.updateLabel(owner, a.id, { name: "gamma", color: "#333333" })).name).toBe("gamma");
        await expect(config.updateLabel(owner, a.id, { name: "beta" })).rejects.toMatchObject({ status: 409 });
        await expect(config.updateLabel(member, a.id, { name: "x" })).rejects.toMatchObject({ status: 403 });

        const s = await config.updateWorkspaceSettings(ws, { name: "Renamed WS", defaultSprintDays: 10, weekStartsOn: 0, timezone: "Asia/Kolkata" });
        expect(s).toMatchObject({ name: "Renamed WS", settings: { defaultSprintDays: 10, weekStartsOn: 0, timezone: "Asia/Kolkata" } });
    });
});
