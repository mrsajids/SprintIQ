import prisma from "../lib/prisma.js";
import { badRequest, conflict, notFound } from "../lib/errors.js";
import { MAX_RANK_LENGTH, evenRanks, rankBetween } from "../lib/rank.js";
import { Prisma } from "../generated/prisma/client.js";
import type { MoveTaskData } from "../schemas/task.schemas.js";
import { PERM, requirePermission } from "./access.service.js";
import { logActivity, type ActivityEntry } from "./activity.service.js";
import { issueInclude, toIssueDto } from "./task.service.js";

type Tx = Prisma.TransactionClient;

export interface MoveWarning {
    type: "WIP_LIMIT"
    statusId: string
    statusName: string
    limit: number
    count: number
}

/** Rewrites every rank in the project with short, evenly spaced values (same order). */
export async function rebalanceRanks(tx: Tx, projectId: string) {
    const rows = await tx.task.findMany({ where: { projectId }, orderBy: [{ rank: "asc" }, { id: "asc" }], select: { id: true } });
    const ranks = evenRanks(rows.length);
    // One statement per 1000 rows instead of a round trip per row.
    for (let i = 0; i < rows.length; i += 1000) {
        const values = rows.slice(i, i + 1000).map((r, j) => Prisma.sql`(${r.id}, ${ranks[i + j]})`);
        await tx.$executeRaw`UPDATE "Task" AS t SET "rank" = v.rank FROM (VALUES ${Prisma.join(values)}) AS v(id, rank) WHERE t.id = v.id`;
    }
    return rows.length;
}

/**
 * Moves an issue: status, sprint (or backlog) and position in one transaction.
 * Moves in one project are serialised with a row lock, so neighbours read here are current.
 */
export async function moveTask(userId: string, taskId: string, input: MoveTaskData) {
    const found = await prisma.task.findUnique({
        where: { id: taskId },
        select: { projectId: true, project: { select: { workspaceId: true } } },
    });
    if (!found) throw notFound("Task not found");
    await requirePermission(userId, found.project.workspaceId, PERM.issueEdit, found.projectId);

    const result = await prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT 1 FROM "Project" WHERE id = ${found.projectId} FOR UPDATE`;

        const task = await tx.task.findUniqueOrThrow({
            where: { id: taskId },
            include: { type: { select: { level: true } }, project: { select: { workflowId: true, workspaceId: true } } },
        });
        const data: Prisma.TaskUncheckedUpdateInput = {};
        const log: ActivityEntry[] = [];
        let rebalance = false;

        // Status, checked against the workflow's allowed moves.
        let statusId = task.statusId;
        if (input.statusId && input.statusId !== task.statusId) {
            const target = await tx.workflowStatus.findFirst({
                where: { id: input.statusId, workflowId: task.project.workflowId },
                select: { id: true, name: true, category: true },
            });
            if (!target) throw badRequest("Status does not belong to the project's workflow");
            const allowed = await tx.workflowTransition.findMany({ where: { fromStatusId: task.statusId }, select: { toStatusId: true } });
            if (allowed.length && !allowed.some((t) => t.toStatusId === target.id)) {
                const from = await tx.workflowStatus.findUniqueOrThrow({ where: { id: task.statusId }, select: { name: true } });
                throw badRequest(`The workflow does not allow moving from ${from.name} to ${target.name}`);
            }
            statusId = target.id;
            data.statusId = target.id;
            data.completedAt = target.category === "DONE" ? new Date() : null;
            log.push({ action: "STATUS_CHANGED", field: "statusId", fromValue: task.statusId, toValue: target.id });
        }

        // Sprint or backlog. Epics never sit in a sprint; subtasks follow their parent.
        let sprintId = task.sprintId;
        if (input.sprintId !== undefined && input.sprintId !== task.sprintId) {
            if (task.type.level === "EPIC" && input.sprintId) throw badRequest("Epics are not planned into sprints");
            if (task.type.level === "SUBTASK") throw badRequest("A subtask follows its parent's sprint");
            if (input.sprintId) {
                const sprint = await tx.sprint.findUnique({ where: { id: input.sprintId }, select: { projectId: true, status: true } });
                if (!sprint) throw notFound("Sprint not found");
                if (sprint.projectId !== task.projectId) throw badRequest("Sprint does not belong to the same project as the task");
                if (sprint.status === "COMPLETED") throw badRequest("The sprint is already completed");
            }
            sprintId = input.sprintId;
            data.sprintId = input.sprintId;
            log.push({ action: "MOVED_TO_SPRINT", field: "sprintId", fromValue: task.sprintId, toValue: input.sprintId });
        }

        // Position between two neighbours of the same project.
        if (input.beforeId !== undefined || input.afterId !== undefined) {
            const ids = [input.beforeId, input.afterId].filter((x): x is string => !!x);
            if (ids.includes(taskId)) throw badRequest("An issue cannot be its own neighbour");
            const neighbours = await tx.task.findMany({ where: { id: { in: ids }, projectId: task.projectId }, select: { id: true, rank: true } });
            if (neighbours.length !== ids.length) throw badRequest("Neighbour issues must be in the same project");
            const before = neighbours.find((n) => n.id === input.beforeId)?.rank ?? null;
            const after = neighbours.find((n) => n.id === input.afterId)?.rank ?? null;
            if (before !== null && after !== null && before >= after) {
                throw conflict("The list changed while you were moving; reload and try again");
            }
            const rank = rankBetween(before, after);
            data.rank = rank;
            rebalance = rank.length > MAX_RANK_LENGTH;
        }

        if (Object.keys(data).length) {
            await tx.task.update({ where: { id: taskId }, data });
            if (data.sprintId !== undefined) {
                await tx.task.updateMany({ where: { parentId: taskId }, data: { sprintId: data.sprintId as string | null } });
            }
        }
        if (rebalance) await rebalanceRanks(tx, task.projectId);
        await logActivity(tx, { workspaceId: task.project.workspaceId, projectId: task.projectId, taskId, actorId: userId }, log);

        // Column limit: counted where the board shows the column (same sprint, or the whole project if none).
        const warnings: MoveWarning[] = [];
        if (data.statusId || data.sprintId !== undefined) {
            const status = await tx.workflowStatus.findUniqueOrThrow({ where: { id: statusId }, select: { id: true, name: true, wipLimit: true } });
            if (status.wipLimit !== null) {
                const count = await tx.task.count({ where: { projectId: task.projectId, statusId, parentId: null, ...(sprintId ? { sprintId } : {}) } });
                if (count > status.wipLimit) {
                    warnings.push({ type: "WIP_LIMIT", statusId, statusName: status.name, limit: status.wipLimit, count });
                }
            }
        }

        const issue = await tx.task.findUniqueOrThrow({ where: { id: taskId }, include: issueInclude });
        return { issue: toIssueDto(issue), warnings, rebalanced: rebalance };
    });

    return result;
}
