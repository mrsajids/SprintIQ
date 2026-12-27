import prisma from "../lib/prisma.js";
import { badRequest, notFound } from "../lib/errors.js";
import { rankAfter } from "../lib/rank.js";
import { TaskStatus, type ProjectBoard } from "@sprintiq/shared-types";
import type { IssueTypeLevel, Prisma } from "../generated/prisma/client.js";
import type { CreateTaskData, ListIssuesQuery, UpdateTaskData } from "../schemas/task.schemas.js";
import { PERM, assertWorkspaceMember, getProjectForMember, requirePermission, type PermissionKey } from "./access.service.js";
import { logActivity, type ActivityEntry } from "./activity.service.js";
import {
    CATEGORY_TO_LEGACY,
    LEGACY_TO_CATEGORY,
    getDefaultIssueTypeId,
    getInitialStatus,
    getStatusForCategory,
    assertTransition,
} from "./lookup.service.js";

type Tx = Prisma.TransactionClient;

/* ---------------------------------- Shape --------------------------------- */

const person = { select: { id: true, name: true, avatarColor: true } } as const;

export const issueInclude = {
    project: { select: { key: true } },
    status: { select: { id: true, name: true, category: true, color: true } },
    type: { select: { id: true, name: true, icon: true, color: true, level: true } },
    priority: { select: { id: true, name: true, color: true, icon: true } },
    assignee: person,
    labels: { select: { label: { select: { id: true, name: true, color: true } } } },
    parent: { select: { id: true, number: true, title: true } },
    epic: { select: { id: true, number: true, title: true } },
    _count: { select: { subtasks: true, comments: true } },
} satisfies Prisma.TaskInclude;

const detailInclude = {
    ...issueInclude,
    createdBy: person,
    sprint: { select: { id: true, name: true, status: true } },
    subtasks: { include: issueInclude, orderBy: { rank: "asc" } },
    children: { include: issueInclude, orderBy: { rank: "asc" } },
} satisfies Prisma.TaskInclude;

type IssueRow = Prisma.TaskGetPayload<{ include: typeof issueInclude }>;
type DetailRow = Prisma.TaskGetPayload<{ include: typeof detailInclude }>;

/**
 * API shape of an issue. `status` is still the legacy name the classic web app
 * reads; the configurable status travels as `statusId` / `statusName` / `statusCategory`.
 */
export function toIssueDto({ status, project, labels, parent, epic, _count, ...task }: IssueRow) {
    const ref = (t: { id: string; number: number; title: string } | null) =>
        t && { ...t, key: `${project.key}-${t.number}` };
    return {
        ...task,
        key: `${project.key}-${task.number}`,
        status: CATEGORY_TO_LEGACY[status.category],
        statusName: status.name,
        statusCategory: status.category,
        statusColor: status.color,
        labels: labels.map((l) => l.label),
        parent: ref(parent),
        epic: ref(epic),
        subtaskCount: _count.subtasks,
        commentCount: _count.comments,
    };
}

function toDetailDto({ subtasks, children, createdBy, sprint, ...row }: DetailRow) {
    return {
        ...toIssueDto(row),
        createdBy,
        sprint,
        subtasks: subtasks.map(toIssueDto),
        children: children.map(toIssueDto),
    };
}

/* -------------------------------- Validation ------------------------------- */

interface IssueContext {
    workspaceId: string
    projectId: string
    workflowId: string
    taskId?: string
}

/** The fields whose values decide whether the issue's hierarchy is valid. */
interface Hierarchy {
    level: IssueTypeLevel
    parentId: string | null
    epicId: string | null
}

type RefInput = Pick<UpdateTaskData, "typeId" | "statusId" | "priorityId" | "assigneeId" | "sprintId" | "parentId" | "epicId" | "labelIds">;

/** Checks every id in the input belongs to this workspace / project; returns what it loaded. */
async function checkRefs(tx: Tx, ctx: IssueContext, input: RefInput) {
    const { workspaceId, projectId, workflowId, taskId } = ctx;
    const out: { level?: IssueTypeLevel; status?: { id: string; category: string } } = {};

    if (input.typeId) {
        const type = await tx.issueType.findFirst({ where: { id: input.typeId, workspaceId }, select: { level: true } });
        if (!type) throw badRequest("Issue type does not belong to this workspace");
        out.level = type.level;
    }
    if (input.statusId) {
        const status = await tx.workflowStatus.findFirst({ where: { id: input.statusId, workflowId }, select: { id: true, category: true } });
        if (!status) throw badRequest("Status does not belong to the project's workflow");
        out.status = status;
    }
    if (input.priorityId) {
        const found = await tx.priority.count({ where: { id: input.priorityId, workspaceId } });
        if (!found) throw badRequest("Priority does not belong to this workspace");
    }
    if (input.assigneeId) {
        const found = await tx.workspaceMember.count({ where: { userId: input.assigneeId, workspaceId } });
        if (!found) throw badRequest("Assignee must be a member of this workspace");
    }
    if (input.sprintId) {
        const sprint = await tx.sprint.findUnique({ where: { id: input.sprintId }, select: { projectId: true } });
        if (!sprint) throw notFound("Sprint not found");
        if (sprint.projectId !== projectId) throw badRequest("Sprint does not belong to the same project as the task");
    }
    if (input.parentId) {
        if (input.parentId === taskId) throw badRequest("An issue cannot be its own parent");
        const parent = await tx.task.findFirst({ where: { id: input.parentId, projectId }, select: { type: { select: { level: true } } } });
        if (!parent) throw badRequest("Parent issue must be in the same project");
        if (parent.type.level === "SUBTASK") throw badRequest("A subtask cannot have subtasks");
    }
    if (input.epicId) {
        if (input.epicId === taskId) throw badRequest("An issue cannot be its own epic");
        const epic = await tx.task.findFirst({ where: { id: input.epicId, projectId }, select: { type: { select: { level: true } } } });
        if (!epic) throw badRequest("Epic must be in the same project");
        if (epic.type.level !== "EPIC") throw badRequest("Only an epic-level issue can hold other issues");
    }
    if (input.labelIds?.length) {
        const unique = [...new Set(input.labelIds)];
        const found = await tx.label.count({ where: { id: { in: unique }, workspaceId } });
        if (found !== unique.length) throw badRequest("Every label must belong to this workspace");
    }
    return out;
}

/** Subtasks need a parent, other issues must not have one; epics sit at the top. */
function checkHierarchy({ level, parentId, epicId }: Hierarchy) {
    if (level === "SUBTASK" && !parentId) throw badRequest("A subtask needs a parent issue");
    if (level !== "SUBTASK" && parentId) throw badRequest("Only subtask-type issues can have a parent");
    if (level === "SUBTASK" && epicId) throw badRequest("A subtask belongs to its parent's epic, not directly to one");
    if (level === "EPIC" && epicId) throw badRequest("An epic cannot belong to another epic");
}

/* ---------------------------------- Create --------------------------------- */

export async function createTask(userId: string, projectId: string, input: CreateTaskData) {
    const { id } = await getProjectForMember(userId, projectId, PERM.issueCreate);

    const created = await prisma.$transaction(async (tx) => {
        // Incrementing the counter locks the project row, so numbers never collide.
        const project = await tx.project.update({
            where: { id },
            data: { issueCounter: { increment: 1 } },
            select: { id: true, workspaceId: true, workflowId: true, issueCounter: true },
        });
        const ctx = { workspaceId: project.workspaceId, projectId: project.id, workflowId: project.workflowId };

        const refs = await checkRefs(tx, ctx, input);
        const typeId = input.typeId ?? (await getDefaultIssueTypeId(project.workspaceId, tx));
        const level = refs.level ?? (await tx.issueType.findUniqueOrThrow({ where: { id: typeId }, select: { level: true } })).level;
        checkHierarchy({ level, parentId: input.parentId ?? null, epicId: input.epicId ?? null });

        const status = refs.status ?? (await getInitialStatus(project.workflowId, tx));
        const priorityId =
            input.priorityId !== undefined
                ? input.priorityId
                : ((await tx.priority.findFirst({ where: { workspaceId: project.workspaceId, isDefault: true }, select: { id: true } }))?.id ?? null);
        const last = await tx.task.findFirst({ where: { projectId: project.id }, orderBy: { rank: "desc" }, select: { rank: true } });

        checkDates(input.startDate ?? null, input.dueDate ?? null);
        const task = await tx.task.create({
            data: {
                number: project.issueCounter,
                rank: rankAfter(last?.rank ?? null),
                title: input.title,
                description: input.description ?? null,
                projectId: project.id,
                typeId,
                statusId: status.id,
                priorityId,
                assigneeId: input.assigneeId ?? null,
                sprintId: input.sprintId ?? null,
                parentId: input.parentId ?? null,
                epicId: input.epicId ?? null,
                estimate: input.estimate ?? null,
                startDate: input.startDate ?? null,
                dueDate: input.dueDate ?? null,
                completedAt: status.category === "DONE" ? new Date() : null,
                createdById: userId,
                labels: input.labelIds?.length ? { create: [...new Set(input.labelIds)].map((labelId) => ({ labelId })) } : undefined,
            },
            include: issueInclude,
        });
        await logActivity(tx, { ...ctx, taskId: task.id, actorId: userId }, [{ action: "CREATED" }]);
        return task;
    });

    return toIssueDto(created);
}

/* ---------------------------------- Read ---------------------------------- */

/** Reads need membership only; changes need the given permission on the task's project. */
async function loadTaskForMember(userId: string, taskId: string, permission?: PermissionKey) {
    const task = await prisma.task.findUnique({
        where: { id: taskId },
        select: { id: true, projectId: true, project: { select: { workspaceId: true, workflowId: true, key: true } } },
    });
    if (!task) throw notFound("Task not found");
    if (permission) await requirePermission(userId, task.project.workspaceId, permission, task.projectId);
    else await assertWorkspaceMember(userId, task.project.workspaceId);
    return task;
}

export async function getTask(userId: string, taskId: string) {
    await loadTaskForMember(userId, taskId);
    return toDetailDto(await prisma.task.findUniqueOrThrow({ where: { id: taskId }, include: detailInclude }));
}

const ISSUE_KEY = /^([A-Za-z][A-Za-z0-9]{1,9})-(\d{1,9})$/;

/** Looks an issue up by its key (e.g. ATL-12) within a workspace; membership is checked by middleware. */
export async function getTaskByKey(workspaceId: string, key: string) {
    const match = ISSUE_KEY.exec(key.trim());
    if (!match) throw badRequest("Issue key must look like ATL-12");
    const task = await prisma.task.findFirst({
        where: { number: Number(match[2]), project: { workspaceId, key: match[1].toUpperCase() } },
        include: detailInclude,
    });
    if (!task) throw notFound(`Issue ${key.toUpperCase()} not found`);
    return toDetailDto(task);
}

export async function listIssues(userId: string, workspaceId: string, query: ListIssuesQuery) {
    const and: Prisma.TaskWhereInput[] = [{ project: { workspaceId, archivedAt: null } }];
    const inList = (ids: string[] | undefined) => (ids?.length ? { in: ids } : undefined);

    if (query.projectId?.length) and.push({ projectId: { in: query.projectId } });
    if (query.typeId?.length) and.push({ typeId: { in: query.typeId } });
    if (query.statusId?.length) and.push({ statusId: { in: query.statusId } });
    if (query.statusCategory?.length) {
        and.push({ status: { category: { in: query.statusCategory } } });
    }
    for (const [field, values] of [
        ["priorityId", query.priorityId],
        ["assigneeId", query.assigneeId?.map((v) => (v === "me" ? userId : v))],
    ] as const) {
        if (!values?.length) continue;
        const ids = values.filter((v) => v !== "none");
        const or: Prisma.TaskWhereInput[] = [];
        if (ids.length) or.push({ [field]: inList(ids) });
        if (values.includes("none")) or.push({ [field]: null });
        and.push({ OR: or });
    }
    if (query.labelId?.length) and.push({ labels: { some: { labelId: { in: query.labelId } } } });
    if (query.sprintId) and.push({ sprintId: query.sprintId === "none" ? null : query.sprintId });
    if (query.parentId) and.push({ parentId: query.parentId });
    if (query.epicId) and.push({ epicId: query.epicId });
    if (query.subtasks === "false") and.push({ parentId: null });
    if (query.q) {
        const key = ISSUE_KEY.exec(query.q);
        const or: Prisma.TaskWhereInput[] = [{ title: { contains: query.q, mode: "insensitive" } }];
        if (key) or.push({ number: Number(key[2]), project: { key: key[1].toUpperCase() } });
        if (/^\d{1,9}$/.test(query.q)) or.push({ number: Number(query.q) });
        and.push({ OR: or });
    }

    const where: Prisma.TaskWhereInput = { AND: and };
    const [rows, total] = await Promise.all([
        prisma.task.findMany({
            where,
            include: issueInclude,
            orderBy: [{ rank: "asc" }, { id: "asc" }],
            take: query.limit + 1,
            ...(query.cursor && { cursor: { id: query.cursor }, skip: 1 }),
        }),
        prisma.task.count({ where }),
    ]);
    const hasMore = rows.length > query.limit;
    const items = (hasMore ? rows.slice(0, query.limit) : rows).map(toIssueDto);
    return { items, total, nextCursor: hasMore ? items[items.length - 1].id : null };
}

export async function getProjectBoard(userId: string, projectId: string) {
    const project = await getProjectForMember(userId, projectId);

    const tasks = await prisma.task.findMany({
        where: { projectId: project.id },
        orderBy: { rank: "asc" },
        include: issueInclude,
    });

    const board: ProjectBoard = {
        [TaskStatus.TODO]: [],
        [TaskStatus.IN_PROGRESS]: [],
        [TaskStatus.IN_REVIEW]: [],
        [TaskStatus.DONE]: [],
    };

    for (const task of tasks) {
        const dto = toIssueDto(task);
        board[dto.status].push(dto);
    }

    return board;
}

/* ---------------------------------- Update --------------------------------- */

/** Resolves the requested status (new statusId or legacy name) within the workflow. */
async function resolveStatus(tx: Tx, workflowId: string, input: UpdateTaskData, checked?: { id: string; category: string }) {
    if (checked) return checked;
    if (input.status) return getStatusForCategory(workflowId, LEGACY_TO_CATEGORY[input.status], tx);
    return null;
}

const SIMPLE_FIELDS = ["title", "description", "typeId", "priorityId", "assigneeId", "sprintId", "parentId", "epicId", "estimate", "startDate", "dueDate"] as const;
const ACTION_FOR: Partial<Record<string, ActivityEntry["action"]>> = { assigneeId: "ASSIGNED", sprintId: "MOVED_TO_SPRINT" };

const DUE_BEFORE_START = "Due date cannot be earlier than start date";
function checkDates(start: Date | null, due: Date | null) {
    if (start && due && due < start) throw badRequest(DUE_BEFORE_START);
}

const asText = (v: unknown) => (v === null || v === undefined ? null : v instanceof Date ? v.toISOString() : String(v));

export async function updateTask(userId: string, taskId: string, input: UpdateTaskData) {
    const { project } = await loadTaskForMember(userId, taskId, PERM.issueEdit);

    const updated = await prisma.$transaction(async (tx) => {
        const before = await tx.task.findUniqueOrThrow({
            where: { id: taskId },
            include: {
                type: { select: { level: true } },
                labels: { select: { label: { select: { id: true, name: true } } } },
                _count: { select: { subtasks: true, children: true } },
            },
        });
        const ctx = { workspaceId: project.workspaceId, projectId: before.projectId, workflowId: project.workflowId, taskId };
        const refs = await checkRefs(tx, ctx, input);
        if (input.startDate !== undefined || input.dueDate !== undefined) {
            checkDates(input.startDate !== undefined ? input.startDate : before.startDate, input.dueDate !== undefined ? input.dueDate : before.dueDate);
        }

        const after: Hierarchy = {
            level: refs.level ?? before.type.level,
            parentId: input.parentId !== undefined ? input.parentId : before.parentId,
            epicId: input.epicId !== undefined ? input.epicId : before.epicId,
        };
        if (input.typeId !== undefined || input.parentId !== undefined || input.epicId !== undefined) {
            checkHierarchy(after);
            if (after.level === "SUBTASK" && before._count.subtasks > 0) throw badRequest("An issue with subtasks cannot become a subtask");
            if (after.level !== "EPIC" && before.type.level === "EPIC" && before._count.children > 0) {
                throw badRequest("Move the issues out of this epic before changing its type");
            }
        }

        const status = await resolveStatus(tx, project.workflowId, input, refs.status);
        const statusChanged = status !== null && status.id !== before.statusId;
        if (statusChanged) await assertTransition(tx, before.statusId, status);

        const data: Prisma.TaskUncheckedUpdateInput = {};
        const log: ActivityEntry[] = [];
        for (const field of SIMPLE_FIELDS) {
            const next = input[field];
            if (next === undefined) continue;
            const prev = before[field];
            if (asText(prev) === asText(next)) continue;
            (data as Record<string, unknown>)[field] = next;
            log.push({
                action: ACTION_FOR[field] ?? "UPDATED",
                field,
                // Descriptions can be long; the history only records that it changed.
                fromValue: field === "description" ? null : asText(prev),
                toValue: field === "description" ? null : asText(next),
            });
        }
        if (statusChanged) {
            data.statusId = status.id;
            data.completedAt = status.category === "DONE" ? new Date() : null;
            log.push({ action: "STATUS_CHANGED", field: "statusId", fromValue: before.statusId, toValue: status.id });
        }
        if (input.labelIds) {
            const next = [...new Set(input.labelIds)];
            const prev = before.labels.map((l) => l.label.id);
            if (next.length !== prev.length || next.some((id) => !prev.includes(id))) {
                data.labels = { deleteMany: {}, create: next.map((labelId) => ({ labelId })) };
                const names = await tx.label.findMany({ where: { id: { in: next } }, select: { name: true } });
                log.push({
                    action: "UPDATED",
                    field: "labels",
                    fromValue: before.labels.map((l) => l.label.name).join(", ") || null,
                    toValue: names.map((l) => l.name).join(", ") || null,
                });
            }
        }

        const task = await tx.task.update({ where: { id: taskId }, data, include: issueInclude });
        await logActivity(tx, { workspaceId: ctx.workspaceId, projectId: ctx.projectId, taskId, actorId: userId }, log);
        return task;
    });

    return toIssueDto(updated);
}

/* ---------------------------------- Delete --------------------------------- */

/** Deletes the issue and its subtasks; issues in a deleted epic just leave the epic. */
export async function deleteTask(userId: string, taskId: string) {
    const { project, projectId } = await loadTaskForMember(userId, taskId, PERM.issueDelete);
    await prisma.$transaction(async (tx) => {
        const task = await tx.task.findUniqueOrThrow({ where: { id: taskId }, select: { number: true, title: true } });
        await tx.task.delete({ where: { id: taskId } });
        // The issue's own history is deleted with it; this row keeps a record at project level.
        await logActivity(tx, { workspaceId: project.workspaceId, projectId, taskId: null, actorId: userId }, [
            { action: "DELETED", field: "key", fromValue: `${project.key}-${task.number}`, toValue: task.title },
        ]);
    });
}
