import prisma from "../lib/prisma.js";
import type { CreateProjectData } from "../schemas/project.schemas.js";

export async function createProject(userId: string, input: CreateProjectData) {
    return prisma.project.create({
        data: {
            workspaceId: input.workspaceId,
            name: input.name,
            description: input.description ?? null,
            createdById: userId,
        },
    });
}

export async function getWorkspaceProjects(workspaceId: string) {
    return prisma.project.findMany({
        where: { workspaceId },
        orderBy: { createdAt: "desc" },
    });
}
