import prisma from "../lib/prisma.js";
import { badRequest, notFound } from "../lib/errors.js";
import { SprintStatus } from "@sprintiq/shared-types";
import {
    END_BEFORE_START,
    type CreateSprintData,
    type UpdateSprintData,
} from "../schemas/sprint.schemas.js";
import { assertWorkspaceMember, getProjectForMember } from "./access.service.js";

export async function createSprint(userId: string, projectId: string, input: CreateSprintData) {
    const project = await getProjectForMember(userId, projectId);

    return prisma.sprint.create({
        data: {
            name: input.name,
            goal: input.goal ?? null,
            status: input.status ?? SprintStatus.PLANNED,
            startDate: input.startDate ?? null,
            endDate: input.endDate ?? null,
            projectId: project.id,
        },
    });
}

export async function getProjectSprints(userId: string, projectId: string) {
    const project = await getProjectForMember(userId, projectId);

    return prisma.sprint.findMany({
        where: { projectId: project.id },
        orderBy: { createdAt: "desc" },
    });
}

export async function updateSprint(userId: string, sprintId: string, input: UpdateSprintData) {
    const sprint = await prisma.sprint.findUnique({
        where: { id: sprintId },
        select: {
            startDate: true,
            endDate: true,
            project: { select: { workspaceId: true } },
        },
    });

    if (!sprint) {
        throw notFound("Sprint not found");
    }

    await assertWorkspaceMember(userId, sprint.project.workspaceId);

    // Compare against the stored date for whichever side is not being changed.
    const start = input.startDate !== undefined ? input.startDate : sprint.startDate;
    const end = input.endDate !== undefined ? input.endDate : sprint.endDate;

    if (start && end && end < start) {
        throw badRequest(END_BEFORE_START);
    }

    // Fields left undefined are not changed by Prisma.
    return prisma.sprint.update({
        where: { id: sprintId },
        data: {
            name: input.name,
            goal: input.goal,
            status: input.status,
            startDate: input.startDate,
            endDate: input.endDate,
        },
    });
}
