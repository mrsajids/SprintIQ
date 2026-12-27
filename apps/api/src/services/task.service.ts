import prisma from "../lib/prisma.js";
import { badRequest, notFound } from "../lib/errors.js";
import { rankAfter } from "../lib/rank.js";
import { TaskStatus, type ProjectBoard } from "@sprintiq/shared-types";
import type { Prisma } from "../generated/prisma/client.js";
import type { CreateTaskData, UpdateTaskData } from "../schemas/task.schemas.js";
import { assertWorkspaceMember, getProjectForMember } from "./access.service.js";
import {
    CATEGORY_TO_LEGACY,
    LEGACY_TO_CATEGORY,
    getDefaultIssueTypeId,
    getInitialStatus,
    getStatusForCategory,
} from "./lookup.service.js";

const taskInclude = {
    status: { select: { id: true, name: true, category: true, color: true } },
    project: { select: { key: true } },
} satisfies Prisma.TaskInclude;

type TaskWithStatus = Prisma.TaskGetPayload<{ include: typeof taskInclude }>;

/**
 * API shape of a task. `status` is still the legacy name the current web app
 * reads; the configurable status travels as `statusId` / `statusName`.
 */
function toTaskDto({ status, project, ...task }: TaskWithStatus) {
    return {
        ...task,
        key: `${project.key}-${task.number}`,
        status: CATEGORY_TO_LEGACY[status.category],
        statusName: status.name,
        statusCategory: status.category,
        statusColor: status.color,
    };
}

export async function createTask(userId: string, projectId: string, input: CreateTaskData) {
    const { id } = await getProjectForMember(userId, projectId);

    const task = await prisma.$transaction(async (tx) => {
        // Incrementing the counter locks the project row, so numbers never collide.
        const project = await tx.project.update({
            where: { id },
            data: { issueCounter: { increment: 1 } },
            select: { id: true, workspaceId: true, workflowId: true, issueCounter: true },
        });

        const [status, typeId, last] = await Promise.all([
            getInitialStatus(project.workflowId, tx),
            getDefaultIssueTypeId(project.workspaceId, tx),
            tx.task.findFirst({
                where: { projectId: project.id },
                orderBy: { rank: "desc" },
                select: { rank: true },
            }),
        ]);

        return tx.task.create({
            data: {
                number: project.issueCounter,
                rank: rankAfter(last?.rank ?? null),
                title: input.title,
                description: input.description ?? null,
                projectId: project.id,
                typeId,
                statusId: status.id,
                createdById: userId,
            },
            include: taskInclude,
        });
    });

    return toTaskDto(task);
}

export async function getProjectBoard(userId: string, projectId: string) {
    const project = await getProjectForMember(userId, projectId);

    const tasks = await prisma.task.findMany({
        where: { projectId: project.id },
        orderBy: { rank: "asc" },
        include: taskInclude,
    });

    const board: ProjectBoard = {
        [TaskStatus.TODO]: [],
        [TaskStatus.IN_PROGRESS]: [],
        [TaskStatus.IN_REVIEW]: [],
        [TaskStatus.DONE]: [],
    };

    for (const task of tasks) {
        const dto = toTaskDto(task);
        board[dto.status].push(dto);
    }

    return board;
}

/** Resolves the requested status (new statusId or legacy name) within the workflow. */
async function resolveStatus(workflowId: string, input: UpdateTaskData) {
    if (input.statusId) {
        const status = await prisma.workflowStatus.findUnique({ where: { id: input.statusId } });
        if (!status || status.workflowId !== workflowId) {
            throw badRequest("Status does not belong to the project's workflow");
        }
        return status;
    }
    if (input.status) {
        return getStatusForCategory(workflowId, LEGACY_TO_CATEGORY[input.status]);
    }
    return null;
}

export async function updateTask(userId: string, taskId: string, input: UpdateTaskData) {
    const task = await prisma.task.findUnique({
        where: { id: taskId },
        select: {
            projectId: true,
            statusId: true,
            project: { select: { workspaceId: true, workflowId: true } },
        },
    });

    if (!task) {
        throw notFound("Task not found");
    }

    await assertWorkspaceMember(userId, task.project.workspaceId);

    if (input.sprintId) {
        const sprint = await prisma.sprint.findUnique({
            where: { id: input.sprintId },
            select: { projectId: true },
        });

        if (!sprint) {
            throw notFound("Sprint not found");
        }

        if (sprint.projectId !== task.projectId) {
            throw badRequest("Sprint does not belong to the same project as the task");
        }
    }

    const status = await resolveStatus(task.project.workflowId, input);
    const statusChanged = status !== null && status.id !== task.statusId;

    // Fields left undefined are not changed by Prisma.
    const updated = await prisma.task.update({
        where: { id: taskId },
        data: {
            title: input.title,
            description: input.description,
            sprintId: input.sprintId,
            ...(statusChanged && {
                statusId: status.id,
                completedAt: status.category === "DONE" ? new Date() : null,
            }),
        },
        include: taskInclude,
    });

    return toTaskDto(updated);
}
