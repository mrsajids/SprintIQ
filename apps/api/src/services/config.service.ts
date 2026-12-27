import prisma from "../lib/prisma.js";
import { badRequest, conflict, notFound } from "../lib/errors.js";
import { Prisma } from "../generated/prisma/client.js";
import type {
    CreateIssueTypeData, CreatePriorityData, CreateStatusData, TransitionsData, UpdateIssueTypeData, UpdateLabelData, UpdatePriorityData,
    UpdateStatusData, UpdateWorkspaceSettingsData,
} from "../schemas/config.schemas.js";
import { PERM, assertWorkspaceMember, requirePermission } from "./access.service.js";

type Tx = Prisma.TransactionClient;

/** Every workflow keeps at least one status in each of these, so boards, sprints and "done" keep working. */
const REQUIRED = ["TODO", "IN_PROGRESS", "DONE"] as const;
const CATEGORY_NAME: Record<string, string> = { TODO: "To Do", IN_PROGRESS: "In Progress", DONE: "Done" };

/** Turns a unique-name clash into a 409 with a readable message. */
async function unique<T>(what: string, name: string | undefined, run: () => Promise<T>) {
    try {
        return await run();
    } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw conflict(`${what} named "${name}" already exists`);
        throw error;
    }
}

/** Positions follow the given order; the list must hold every id exactly once. */
async function reorder(tx: Tx, current: string[], ids: string[], update: (id: string, position: number) => Promise<unknown>) {
    if (ids.length !== current.length || ids.some((id) => !current.includes(id))) throw badRequest("ids must list every item exactly once");
    for (const [position, id] of ids.entries()) await update(id, position);
}

/* -------------------------------- Statuses -------------------------------- */

async function loadWorkflow(userId: string, workflowId: string) {
    const workflow = await prisma.workflow.findUnique({ where: { id: workflowId }, select: { id: true, workspaceId: true } });
    if (!workflow) throw notFound("Workflow not found");
    await requirePermission(userId, workflow.workspaceId, PERM.workflowEdit);
    return workflow;
}

async function loadStatus(userId: string, statusId: string) {
    const status = await prisma.workflowStatus.findUnique({ where: { id: statusId }, include: { workflow: { select: { workspaceId: true } } } });
    if (!status) throw notFound("Status not found");
    await requirePermission(userId, status.workflow.workspaceId, PERM.workflowEdit);
    return status;
}

async function assertCategories(tx: Tx, workflowId: string) {
    const statuses = await tx.workflowStatus.findMany({ where: { workflowId }, select: { category: true } });
    const missing = REQUIRED.filter((c) => !statuses.some((s) => s.category === c));
    if (missing.length) throw badRequest(`The workflow needs at least one ${missing.map((c) => CATEGORY_NAME[c]).join(", ")} status`);
}

/** Done issues carry a completion date; it follows the status's category. */
async function syncCompleted(tx: Tx, statusId: string, category: string) {
    if (category === "DONE") await tx.task.updateMany({ where: { statusId, completedAt: null }, data: { completedAt: new Date() } });
    else await tx.task.updateMany({ where: { statusId, completedAt: { not: null } }, data: { completedAt: null } });
}

export async function createStatus(userId: string, workflowId: string, input: CreateStatusData) {
    const workflow = await loadWorkflow(userId, workflowId);
    const last = await prisma.workflowStatus.findFirst({ where: { workflowId: workflow.id }, orderBy: { position: "desc" }, select: { position: true } });
    return unique("A status", input.name, () =>
        prisma.workflowStatus.create({ data: { workflowId: workflow.id, name: input.name, category: input.category, color: input.color, wipLimit: input.wipLimit ?? null, position: (last?.position ?? -1) + 1 } }),
    );
}

export async function updateStatus(userId: string, statusId: string, input: UpdateStatusData) {
    const status = await loadStatus(userId, statusId);
    return unique("A status", input.name, () =>
        prisma.$transaction(async (tx) => {
            if (input.isInitial) await tx.workflowStatus.updateMany({ where: { workflowId: status.workflowId, isInitial: true }, data: { isInitial: false } });
            const updated = await tx.workflowStatus.update({
                where: { id: statusId },
                data: { name: input.name, category: input.category, color: input.color, wipLimit: input.wipLimit, isInitial: input.isInitial },
            });
            if (input.category && input.category !== status.category) {
                await assertCategories(tx, status.workflowId);
                await syncCompleted(tx, statusId, input.category);
            }
            return updated;
        }),
    );
}

export async function reorderStatuses(userId: string, workflowId: string, ids: string[]) {
    const workflow = await loadWorkflow(userId, workflowId);
    return prisma.$transaction(async (tx) => {
        const current = await tx.workflowStatus.findMany({ where: { workflowId: workflow.id }, select: { id: true } });
        await reorder(tx, current.map((s) => s.id), ids, (id, position) => tx.workflowStatus.update({ where: { id }, data: { position } }));
        return tx.workflowStatus.findMany({ where: { workflowId: workflow.id }, orderBy: { position: "asc" } });
    });
}

/**
 * Deletes a status. Its issues move to `moveTo` (required when it has issues), which
 * also becomes the initial status if this one was. Its allowed moves go with it.
 */
export async function deleteStatus(userId: string, statusId: string, moveTo?: string) {
    const status = await loadStatus(userId, statusId);
    return prisma.$transaction(async (tx) => {
        const count = await tx.task.count({ where: { statusId } });
        const target = moveTo ? await tx.workflowStatus.findFirst({ where: { id: moveTo, workflowId: status.workflowId } }) : null;
        if (moveTo && (!target || target.id === statusId)) throw badRequest("moveTo must be another status of the same workflow");
        if (count && !target) throw badRequest(`${count} issue${count === 1 ? " uses" : "s use"} this status: choose a status to move ${count === 1 ? "it" : "them"} to`);
        if (status.isInitial && !target) {
            const next = await tx.workflowStatus.findFirst({ where: { workflowId: status.workflowId, id: { not: statusId } }, orderBy: { position: "asc" } });
            if (next) await tx.workflowStatus.update({ where: { id: next.id }, data: { isInitial: true } });
        }
        if (target) {
            await tx.task.updateMany({ where: { statusId }, data: { statusId: target.id } });
            await syncCompleted(tx, target.id, target.category);
            if (status.isInitial) await tx.workflowStatus.update({ where: { id: target.id }, data: { isInitial: true } });
        }
        await tx.workflowStatus.delete({ where: { id: statusId } });
        await assertCategories(tx, status.workflowId);
        return { deleted: statusId, moved: count };
    });
}

export async function getTransitions(userId: string, workflowId: string) {
    const workflow = await prisma.workflow.findUnique({ where: { id: workflowId }, select: { id: true, workspaceId: true } });
    if (!workflow) throw notFound("Workflow not found");
    await assertWorkspaceMember(userId, workflow.workspaceId);
    const rows = await prisma.workflowTransition.findMany({ where: { workflowId }, select: { fromStatusId: true, toStatusId: true } });
    return rows.map((r) => ({ from: r.fromStatusId, to: r.toStatusId }));
}

/** Replaces the allowed moves. A status with no outgoing moves allows any move. */
export async function setTransitions(userId: string, workflowId: string, input: TransitionsData) {
    const workflow = await loadWorkflow(userId, workflowId);
    return prisma.$transaction(async (tx) => {
        const ids = new Set((await tx.workflowStatus.findMany({ where: { workflowId: workflow.id }, select: { id: true } })).map((s) => s.id));
        if (input.transitions.some((t) => !ids.has(t.from) || !ids.has(t.to))) throw badRequest("Every transition must join two statuses of this workflow");
        const pairs = [...new Map(input.transitions.map((t) => [`${t.from}>${t.to}`, t])).values()];
        await tx.workflowTransition.deleteMany({ where: { workflowId: workflow.id } });
        await tx.workflowTransition.createMany({ data: pairs.map((t) => ({ workflowId: workflow.id, fromStatusId: t.from, toStatusId: t.to })) });
        return pairs;
    });
}

/* ------------------------------- Issue types ------------------------------ */

async function loadType(userId: string, typeId: string) {
    const type = await prisma.issueType.findUnique({ where: { id: typeId } });
    if (!type) throw notFound("Issue type not found");
    await requirePermission(userId, type.workspaceId, PERM.workflowEdit);
    return type;
}

export async function createIssueType(workspaceId: string, input: CreateIssueTypeData) {
    const last = await prisma.issueType.findFirst({ where: { workspaceId }, orderBy: { position: "desc" }, select: { position: true } });
    return unique("An issue type", input.name, () => prisma.issueType.create({ data: { workspaceId, ...input, position: (last?.position ?? -1) + 1 } }));
}

export async function updateIssueType(userId: string, typeId: string, input: UpdateIssueTypeData) {
    const type = await loadType(userId, typeId);
    if (input.level && input.level !== type.level) {
        if (type.isDefault) throw badRequest("The default type must stay a standard type: make another type the default first");
        const used = await prisma.task.count({ where: { typeId } });
        if (used) throw conflict(`${used} issue${used === 1 ? " uses" : "s use"} this type, so its level cannot change`);
        if (type.level === "STANDARD" && (await prisma.issueType.count({ where: { workspaceId: type.workspaceId, level: "STANDARD" } })) === 1)
            throw badRequest("The workspace needs at least one standard issue type");
    }
    if (input.isDefault && (input.level ?? type.level) !== "STANDARD") throw badRequest("Only a standard type can be the default");
    return unique("An issue type", input.name, () =>
        prisma.$transaction(async (tx) => {
            if (input.isDefault) await tx.issueType.updateMany({ where: { workspaceId: type.workspaceId, isDefault: true }, data: { isDefault: false } });
            return tx.issueType.update({ where: { id: typeId }, data: input });
        }),
    );
}

export async function reorderIssueTypes(workspaceId: string, ids: string[]) {
    return prisma.$transaction(async (tx) => {
        const current = await tx.issueType.findMany({ where: { workspaceId }, select: { id: true } });
        await reorder(tx, current.map((t) => t.id), ids, (id, position) => tx.issueType.update({ where: { id }, data: { position } }));
        return tx.issueType.findMany({ where: { workspaceId }, orderBy: { position: "asc" } });
    });
}

/** Deletes a type; its issues move to `moveTo`, which must have the same level. The default type cannot be deleted. */
export async function deleteIssueType(userId: string, typeId: string, moveTo?: string) {
    const type = await loadType(userId, typeId);
    if (type.isDefault) throw badRequest("Make another type the default before deleting this one");
    return prisma.$transaction(async (tx) => {
        const count = await tx.task.count({ where: { typeId } });
        const target = moveTo ? await tx.issueType.findFirst({ where: { id: moveTo, workspaceId: type.workspaceId } }) : null;
        if (moveTo && (!target || target.id === typeId)) throw badRequest("moveTo must be another issue type of this workspace");
        if (target && target.level !== type.level) throw badRequest(`Issues can only move to another ${type.level.toLowerCase()} type`);
        if (count && !target) throw badRequest(`${count} issue${count === 1 ? " uses" : "s use"} this type: choose a type to move ${count === 1 ? "it" : "them"} to`);
        if (type.level === "STANDARD" && (await tx.issueType.count({ where: { workspaceId: type.workspaceId, level: "STANDARD" } })) === 1)
            throw badRequest("The workspace needs at least one standard issue type");
        if (target) await tx.task.updateMany({ where: { typeId }, data: { typeId: target.id } });
        await tx.issueType.delete({ where: { id: typeId } });
        return { deleted: typeId, moved: count };
    });
}

/* ------------------------------- Priorities ------------------------------- */

async function loadPriority(userId: string, priorityId: string) {
    const priority = await prisma.priority.findUnique({ where: { id: priorityId } });
    if (!priority) throw notFound("Priority not found");
    await requirePermission(userId, priority.workspaceId, PERM.workflowEdit);
    return priority;
}

export async function createPriority(workspaceId: string, input: CreatePriorityData) {
    const last = await prisma.priority.findFirst({ where: { workspaceId }, orderBy: { position: "desc" }, select: { position: true } });
    return unique("A priority", input.name, () =>
        prisma.priority.create({ data: { workspaceId, name: input.name, color: input.color, icon: input.icon ?? null, position: (last?.position ?? -1) + 1 } }),
    );
}

/** `isDefault: true` makes it the priority of new issues; false leaves new issues without one. */
export async function updatePriority(userId: string, priorityId: string, input: UpdatePriorityData) {
    const priority = await loadPriority(userId, priorityId);
    return unique("A priority", input.name, () =>
        prisma.$transaction(async (tx) => {
            if (input.isDefault) await tx.priority.updateMany({ where: { workspaceId: priority.workspaceId, isDefault: true }, data: { isDefault: false } });
            return tx.priority.update({ where: { id: priorityId }, data: input });
        }),
    );
}

export async function reorderPriorities(workspaceId: string, ids: string[]) {
    return prisma.$transaction(async (tx) => {
        const current = await tx.priority.findMany({ where: { workspaceId }, select: { id: true } });
        await reorder(tx, current.map((p) => p.id), ids, (id, position) => tx.priority.update({ where: { id }, data: { position } }));
        return tx.priority.findMany({ where: { workspaceId }, orderBy: { position: "asc" } });
    });
}

/** Deletes a priority; its issues move to `moveTo`, or lose their priority when it is null or left out. */
export async function deletePriority(userId: string, priorityId: string, moveTo?: string | null) {
    const priority = await loadPriority(userId, priorityId);
    return prisma.$transaction(async (tx) => {
        const target = moveTo ? await tx.priority.findFirst({ where: { id: moveTo, workspaceId: priority.workspaceId } }) : null;
        if (moveTo && (!target || target.id === priorityId)) throw badRequest("moveTo must be another priority of this workspace");
        const { count } = await tx.task.updateMany({ where: { priorityId }, data: { priorityId: target?.id ?? null } });
        await tx.priority.delete({ where: { id: priorityId } });
        return { deleted: priorityId, moved: count };
    });
}

/* --------------------------------- Labels --------------------------------- */

export async function updateLabel(userId: string, labelId: string, input: UpdateLabelData) {
    const label = await prisma.label.findUnique({ where: { id: labelId }, select: { workspaceId: true } });
    if (!label) throw notFound("Label not found");
    await requirePermission(userId, label.workspaceId, PERM.workflowEdit);
    return unique("A label", input.name, () => prisma.label.update({ where: { id: labelId }, data: input }));
}

/* ---------------------------- Workspace settings --------------------------- */

/** Name and WorkspaceSetting values; membership and member.manage are checked by middleware. */
export async function updateWorkspaceSettings(workspaceId: string, input: UpdateWorkspaceSettingsData) {
    const { name, ...settings } = input;
    return prisma.$transaction(async (tx) => {
        const workspace = name ? await tx.workspace.update({ where: { id: workspaceId }, data: { name } }) : await tx.workspace.findUniqueOrThrow({ where: { id: workspaceId } });
        const saved = await tx.workspaceSetting.upsert({ where: { workspaceId }, create: { workspaceId, ...settings }, update: settings });
        return { id: workspace.id, name: workspace.name, settings: saved };
    });
}
