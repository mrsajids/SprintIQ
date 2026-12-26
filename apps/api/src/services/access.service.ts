import prisma from "../lib/prisma.js";
import { forbidden, notFound } from "../lib/errors.js";

const NOT_A_MEMBER = "You are not a member of this workspace";

/**
 * Permission keys (rows of the Permission table) checked by the API.
 * Comments count as editing an issue. Project settings and archiving use "project.delete"
 * ("Archive or delete the project") until a dedicated key is added.
 */
export const PERM = {
    projectCreate: "project.create",
    projectManage: "project.delete",
    memberInvite: "member.invite",
    memberManage: "member.manage",
    workflowEdit: "workflow.edit",
    issueCreate: "issue.create",
    issueEdit: "issue.edit",
    issueDelete: "issue.delete",
    sprintManage: "sprint.manage",
} as const;

export type PermissionKey = (typeof PERM)[keyof typeof PERM];

export async function assertWorkspaceMember(userId: string, workspaceId: string) {
    const membership = await prisma.workspaceMember.findUnique({
        where: { userId_workspaceId: { userId, workspaceId } },
    });

    if (!membership) {
        throw forbidden(NOT_A_MEMBER);
    }

    return membership;
}

const roleSelect = { systemKey: true, permissions: { select: { permissionKey: true } } } as const;

/**
 * The permissions a user has in a workspace, or in one of its projects.
 * The workspace owner has every permission. Otherwise a role set on the project
 * replaces the workspace role for that project.
 */
export async function getPermissions(userId: string, workspaceId: string, projectId?: string): Promise<Set<string>> {
    const membership = await prisma.workspaceMember.findUnique({
        where: { userId_workspaceId: { userId, workspaceId } },
        select: { role: { select: roleSelect } },
    });
    if (!membership) throw forbidden(NOT_A_MEMBER);

    if (membership.role.systemKey === "owner") {
        const all = await prisma.permission.findMany({ select: { key: true } });
        return new Set(all.map((p) => p.key));
    }

    let role = membership.role;
    if (projectId) {
        const override = await prisma.projectMember.findUnique({
            where: { projectId_userId: { projectId, userId } },
            select: { role: { select: roleSelect } },
        });
        if (override?.role) role = override.role;
    }
    return new Set(role.permissions.map((p) => p.permissionKey));
}

/** Throws 403 unless the user has the permission (checked at project level when projectId is given). */
export async function requirePermission(userId: string, workspaceId: string, key: PermissionKey, projectId?: string) {
    const keys = await getPermissions(userId, workspaceId, projectId);
    if (!keys.has(key)) throw forbidden("You don't have permission to do this");
}

/** Loads a project and checks the user belongs to its workspace, and has the permission when one is given. */
export async function getProjectForMember(userId: string, projectId: string, permission?: PermissionKey) {
    const project = await prisma.project.findUnique({
        where: { id: projectId },
        select: { id: true, workspaceId: true },
    });

    if (!project) {
        throw notFound("Project not found");
    }

    if (permission) await requirePermission(userId, project.workspaceId, permission, project.id);
    else await assertWorkspaceMember(userId, project.workspaceId);
    return project;
}

/**
 * What the client needs to show or hide actions: the workspace-level permissions,
 * plus the permissions for each project where the user has a project role.
 */
export async function getMyPermissions(userId: string, workspaceId: string) {
    const workspace = await getPermissions(userId, workspaceId);
    const overrides = await prisma.projectMember.findMany({
        where: { userId, roleId: { not: null }, project: { workspaceId } },
        select: { projectId: true },
    });
    const projects: Record<string, string[]> = {};
    for (const { projectId } of overrides) {
        projects[projectId] = [...(await getPermissions(userId, workspaceId, projectId))];
    }
    return { workspace: [...workspace], projects };
}
