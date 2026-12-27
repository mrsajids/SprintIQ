import prisma from "../lib/prisma.js";
import { conflict } from "../lib/errors.js";
import { Prisma } from "../generated/prisma/client.js";
import { firstFree, projectKeyBase } from "../lib/naming.js";
import type { CreateProjectData } from "../schemas/project.schemas.js";
import { getDefaultWorkflowId } from "./lookup.service.js";

async function uniqueProjectKey(workspaceId: string, name: string) {
    const base = projectKeyBase(name);
    const taken = await prisma.project.findMany({
        where: { workspaceId, key: { startsWith: base } },
        select: { key: true },
    });
    return firstFree(base, taken.map((p) => p.key));
}

export async function createProject(userId: string, input: CreateProjectData) {
    const workflowId = await getDefaultWorkflowId(input.workspaceId);
    const key = await uniqueProjectKey(input.workspaceId, input.name);

    try {
        return await prisma.$transaction(async (tx) => {
            const project = await tx.project.create({
                data: {
                    workspaceId: input.workspaceId,
                    name: input.name,
                    description: input.description ?? null,
                    key,
                    workflowId,
                    createdById: userId,
                    leadId: userId,
                },
            });

            // Same access as before: every workspace member can open the project.
            const members = await tx.workspaceMember.findMany({
                where: { workspaceId: input.workspaceId },
                select: { userId: true },
            });
            await tx.projectMember.createMany({
                data: members.map((m) => ({ projectId: project.id, userId: m.userId })),
                skipDuplicates: true,
            });

            return project;
        });
    } catch (error) {
        // Two projects created at the same moment can pick the same key.
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
            throw conflict("A project with this key was just created; please try again");
        }
        throw error;
    }
}

export async function getWorkspaceProjects(workspaceId: string) {
    return prisma.project.findMany({
        where: { workspaceId, archivedAt: null },
        orderBy: { createdAt: "desc" },
    });
}
