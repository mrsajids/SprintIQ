import prisma from "../lib/prisma.js";
import { forbidden, notFound } from "../lib/errors.js";

const NOT_A_MEMBER = "You are not a member of this workspace";

export async function assertWorkspaceMember(userId: string, workspaceId: string) {
    const membership = await prisma.workspaceMember.findUnique({
        where: { userId_workspaceId: { userId, workspaceId } },
    });

    if (!membership) {
        throw forbidden(NOT_A_MEMBER);
    }

    return membership;
}

/** Loads a project and checks the user belongs to its workspace. */
export async function getProjectForMember(userId: string, projectId: string) {
    const project = await prisma.project.findUnique({
        where: { id: projectId },
        select: { id: true, workspaceId: true },
    });

    if (!project) {
        throw notFound("Project not found");
    }

    await assertWorkspaceMember(userId, project.workspaceId);
    return project;
}
