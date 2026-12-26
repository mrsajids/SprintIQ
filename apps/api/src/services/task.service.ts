import prisma from "../lib/prisma.js";
import { badRequest, notFound } from "../lib/errors.js";
import { TaskStatus, type ProjectBoard } from "@sprintiq/shared-types";
import type { CreateTaskData, UpdateTaskData } from "../schemas/task.schemas.js";
import { assertWorkspaceMember, getProjectForMember } from "./access.service.js";

export async function createTask(userId: string, projectId: string, input: CreateTaskData) {
    const project = await getProjectForMember(userId, projectId);

    return prisma.task.create({
        data: {
            title: input.title,
            description: input.description ?? null,
            status: TaskStatus.TODO,
            projectId: project.id,
            createdById: userId,
        },
    });
}

export async function getProjectBoard(userId: string, projectId: string) {
    const project = await getProjectForMember(userId, projectId);

    const tasks = await prisma.task.findMany({
        where: { projectId: project.id },
        orderBy: { createdAt: "asc" },
    });

    const board: ProjectBoard = {
        [TaskStatus.TODO]: [],
        [TaskStatus.IN_PROGRESS]: [],
        [TaskStatus.IN_REVIEW]: [],
        [TaskStatus.DONE]: [],
    };

    for (const task of tasks) {
        board[task.status].push(task);
    }

    return board;
}

export async function updateTask(userId: string, taskId: string, input: UpdateTaskData) {
    const task = await prisma.task.findUnique({
        where: { id: taskId },
        select: { projectId: true, project: { select: { workspaceId: true } } },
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

    // Fields left undefined are not changed by Prisma.
    return prisma.task.update({
        where: { id: taskId },
        data: {
            title: input.title,
            description: input.description,
            status: input.status,
            sprintId: input.sprintId,
        },
    });
}
