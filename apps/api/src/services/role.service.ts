import prisma from "../lib/prisma.js";
import { badRequest, conflict, forbidden, notFound } from "../lib/errors.js";
import { Prisma } from "../generated/prisma/client.js";
import { PERM, getPermissions, requirePermission } from "./access.service.js";

const OWNER_LOCKED = "The Owner role always has every permission and can't be changed";

/* ---------------------------------- Roles --------------------------------- */

/** Every permission (for the grid) and every role with its permissions and how many people hold it. */
export async function listRoles(workspaceId: string) {
    const [permissions, roles] = await Promise.all([
        prisma.permission.findMany({ orderBy: { position: "asc" } }),
        prisma.role.findMany({
            where: { workspaceId },
            orderBy: { position: "asc" },
            include: {
                permissions: { select: { permissionKey: true } },
                _count: { select: { members: true, projectMembers: true } },
            },
        }),
    ]);
    return {
        permissions,
        roles: roles.map(({ permissions: keys, _count, ...role }) => ({
            ...role,
            permissions: keys.map((k) => k.permissionKey),
            memberCount: _count.members,
            projectRoleCount: _count.projectMembers,
        })),
    };
}

const roleDto = async (workspaceId: string, id: string) => (await listRoles(workspaceId)).roles.find((r) => r.id === id)!;

/**
 * Checks the keys exist, and that the actor only grants permissions they have themselves,
 * so nobody can create or widen a role beyond their own access.
 */
async function checkGrant(actorId: string, workspaceId: string, wanted: string[], current: string[] = []) {
    const known = new Set((await prisma.permission.findMany({ select: { key: true } })).map((p) => p.key));
    const unknown = wanted.filter((k) => !known.has(k));
    if (unknown.length) throw badRequest(`Unknown permission: ${unknown.join(", ")}`);
    const mine = await getPermissions(actorId, workspaceId);
    const added = wanted.filter((k) => !current.includes(k) && !mine.has(k));
    if (added.length) throw forbidden(`You can't grant permissions you don't have: ${added.join(", ")}`);
}

const nameTaken = (error: unknown, name?: string) => {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw conflict(`A role named "${name}" already exists`);
    }
    throw error;
};

export type RoleInput = { name: string; description?: string | null; color?: string; permissions: string[] };

export async function createRole(actorId: string, workspaceId: string, input: RoleInput) {
    await requirePermission(actorId, workspaceId, PERM.memberManage);
    await checkGrant(actorId, workspaceId, input.permissions);
    const last = await prisma.role.aggregate({ where: { workspaceId }, _max: { position: true } });
    try {
        const role = await prisma.role.create({
            data: {
                workspaceId,
                name: input.name,
                description: input.description ?? null,
                color: input.color ?? "#64748b",
                position: (last._max.position ?? 0) + 1,
                permissions: { create: [...new Set(input.permissions)].map((permissionKey) => ({ permissionKey })) },
            },
        });
        return roleDto(workspaceId, role.id);
    } catch (error) {
        return nameTaken(error, input.name);
    }
}

async function loadRole(actorId: string, roleId: string) {
    const role = await prisma.role.findUnique({ where: { id: roleId }, include: { permissions: { select: { permissionKey: true } } } });
    if (!role) throw notFound("Role not found");
    await requirePermission(actorId, role.workspaceId, PERM.memberManage);
    return role;
}

/** Built-in roles can be renamed and their permissions changed, except Owner, which is fixed. */
export async function updateRole(actorId: string, roleId: string, input: Partial<RoleInput>) {
    const role = await loadRole(actorId, roleId);
    if (role.systemKey === "owner") throw badRequest(OWNER_LOCKED);
    const { permissions, ...fields } = input;
    if (permissions) await checkGrant(actorId, role.workspaceId, permissions, role.permissions.map((p) => p.permissionKey));
    try {
        await prisma.$transaction(async (tx) => {
            await tx.role.update({ where: { id: roleId }, data: fields });
            if (permissions) {
                await tx.rolePermission.deleteMany({ where: { roleId } });
                await tx.rolePermission.createMany({ data: [...new Set(permissions)].map((permissionKey) => ({ roleId, permissionKey })) });
            }
        });
    } catch (error) {
        nameTaken(error, input.name);
    }
    return roleDto(role.workspaceId, roleId);
}

/**
 * Custom roles only. People who hold it must be moved to another role first,
 * or in the same call with `reassignTo`. Project roles using it are cleared and
 * its pending invitations are deleted.
 */
export async function deleteRole(actorId: string, roleId: string, reassignTo?: string) {
    const role = await loadRole(actorId, roleId);
    if (role.builtIn || role.systemKey) throw badRequest("Built-in roles can't be deleted");
    const holders = await prisma.workspaceMember.count({ where: { roleId } });

    if (holders && !reassignTo) {
        throw conflict(`${holders} member${holders === 1 ? " has" : "s have"} this role. Give them another role first.`);
    }
    if (reassignTo) {
        const target = await prisma.role.findFirst({ where: { id: reassignTo, workspaceId: role.workspaceId }, select: { id: true, systemKey: true } });
        if (!target || target.id === roleId) throw badRequest("Choose another role in this workspace to move members to");
        if (target.systemKey === "owner") throw badRequest("Members can't be moved to the Owner role");
    }

    return prisma.$transaction(async (tx) => {
        const moved = reassignTo ? (await tx.workspaceMember.updateMany({ where: { roleId }, data: { roleId: reassignTo } })).count : 0;
        await tx.role.delete({ where: { id: roleId } });
        return { deleted: roleId, reassigned: moved };
    });
}

/* ----------------------------- Project members ----------------------------- */

/** The project team. Each row shows the workspace role, the project role (if any) and which one applies. */
export async function listProjectMembers(userId: string, projectId: string) {
    const project = await prisma.project.findUnique({ where: { id: projectId }, select: { workspaceId: true } });
    if (!project) throw notFound("Project not found");
    await getPermissions(userId, project.workspaceId);

    const role = { select: { id: true, name: true, color: true, systemKey: true } } as const;
    const [rows, workspaceRoles] = await Promise.all([
        prisma.projectMember.findMany({
            where: { projectId },
            include: { user: { select: { id: true, name: true, email: true, avatarColor: true } }, role },
            orderBy: { user: { name: "asc" } },
        }),
        prisma.workspaceMember.findMany({ where: { workspaceId: project.workspaceId }, select: { userId: true, role } }),
    ]);
    const wsRole = new Map(workspaceRoles.map((m) => [m.userId, m.role]));
    return rows
        .filter((r) => wsRole.has(r.userId))
        .map(({ user: { id, ...user }, role: projectRole, createdAt }) => {
            const workspaceRole = wsRole.get(id)!;
            return {
                userId: id,
                ...user,
                workspaceRole,
                projectRole,
                // The owner keeps full access whatever the project role says.
                effectiveRole: workspaceRole.systemKey === "owner" ? workspaceRole : projectRole ?? workspaceRole,
                addedAt: createdAt,
            };
        });
}

/**
 * Add someone to the team, or change their project role (null clears it).
 * Needs project.edit. The project role can't be Owner, the workspace owner can't be given one,
 * and you can't hand out a role with permissions you don't have in this project.
 */
export async function setProjectMember(actorId: string, projectId: string, userId: string, roleId: string | null | undefined) {
    const project = await prisma.project.findUnique({ where: { id: projectId }, select: { workspaceId: true } });
    if (!project) throw notFound("Project not found");
    const { workspaceId } = project;
    const mine = await getPermissions(actorId, workspaceId, projectId);
    if (!mine.has(PERM.projectEdit)) throw forbidden("You don't have permission to do this");

    const member = await prisma.workspaceMember.findUnique({
        where: { userId_workspaceId: { userId, workspaceId } },
        select: { role: { select: { systemKey: true } } },
    });
    if (!member) throw badRequest("Only members of this workspace can join its projects");

    if (roleId) {
        const role = await prisma.role.findFirst({ where: { id: roleId, workspaceId }, include: { permissions: { select: { permissionKey: true } } } });
        if (!role) throw badRequest("That role does not exist in this workspace");
        if (role.systemKey === "owner") throw badRequest("Owner can't be used as a project role");
        if (member.role.systemKey === "owner") throw badRequest("The workspace owner always has full access; a project role wouldn't apply");
        const beyond = role.permissions.map((p) => p.permissionKey).filter((k) => !mine.has(k));
        if (beyond.length) throw forbidden(`You can't give a role with permissions you don't have: ${beyond.join(", ")}`);
    }

    const data = roleId === undefined ? {} : { roleId };
    await prisma.projectMember.upsert({
        where: { projectId_userId: { projectId, userId } },
        update: data,
        create: { projectId, userId, ...data },
    });
    return (await listProjectMembers(actorId, projectId)).find((m) => m.userId === userId)!;
}

export async function removeProjectMember(actorId: string, projectId: string, userId: string) {
    const project = await prisma.project.findUnique({ where: { id: projectId }, select: { workspaceId: true } });
    if (!project) throw notFound("Project not found");
    await requirePermission(actorId, project.workspaceId, PERM.projectEdit, projectId);
    const { count } = await prisma.projectMember.deleteMany({ where: { projectId, userId } });
    if (!count) throw notFound("Not a member of this project");
    return { removed: userId };
}
