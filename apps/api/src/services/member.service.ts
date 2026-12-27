import prisma from "../lib/prisma.js";
import { badRequest, forbidden, notFound } from "../lib/errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import { PERM, getPermissions } from "./access.service.js";

type Tx = Prisma.TransactionClient;

const OPEN = { notIn: ["DONE", "CANCELED"] } as Prisma.EnumStatusCategoryFilter;
const roleSelect = { id: true, name: true, color: true, systemKey: true } as const;

/** Adds a user to a workspace and to every project in it (no project role). */
export async function addMember(tx: Tx, workspaceId: string, userId: string, roleId: string) {
    const member = await tx.workspaceMember.create({ data: { userId, workspaceId, roleId } });
    const projects = await tx.project.findMany({ where: { workspaceId }, select: { id: true } });
    await tx.projectMember.createMany({
        data: projects.map((p) => ({ projectId: p.id, userId })),
        skipDuplicates: true,
    });
    return member;
}

/* ---------------------------------- List ---------------------------------- */

/** Membership is checked by middleware. */
export async function listMembers(workspaceId: string) {
    const [members, open] = await Promise.all([
        prisma.workspaceMember.findMany({
            where: { workspaceId },
            include: {
                user: { select: { id: true, name: true, email: true, title: true, avatarColor: true } },
                role: { select: { ...roleSelect, position: true } },
            },
        }),
        prisma.task.groupBy({
            by: ["assigneeId"],
            where: { project: { workspaceId }, assigneeId: { not: null }, status: { category: OPEN } },
            _count: { _all: true },
            _sum: { estimate: true },
        }),
    ]);
    const load = new Map(open.map((o) => [o.assigneeId, o]));
    return members
        .sort((a, b) => a.role.position - b.role.position || a.user.name.localeCompare(b.user.name))
        .map(({ id: memberId, capacity, createdAt, user: { id: userId, ...profile }, role: { position: _position, ...role } }) => ({
            memberId,
            userId,
            ...profile,
            role,
            capacity,
            openIssues: load.get(userId)?._count._all ?? 0,
            openPoints: load.get(userId)?._sum.estimate ?? 0,
            joinedAt: createdAt,
        }));
}

/* --------------------------------- Change --------------------------------- */

async function loadTarget(workspaceId: string, userId: string) {
    const target = await prisma.workspaceMember.findUnique({
        where: { userId_workspaceId: { userId, workspaceId } },
        include: { role: { select: roleSelect } },
    });
    if (!target) throw notFound("Member not found");
    return target;
}

const OWNER_FIXED = "The owner can't be changed or removed. Transfer ownership to someone else first.";

/**
 * Change a member's role and/or capacity.
 * - Roles need member.manage. Giving someone the Owner role transfers ownership:
 *   only the owner can do it, and the old owner becomes an Admin.
 * - Capacity needs member.manage, or it's your own.
 */
export async function updateMember(actorId: string, workspaceId: string, userId: string, input: { roleId?: string; capacity?: number }) {
    const keys = await getPermissions(actorId, workspaceId);
    const target = await loadTarget(workspaceId, userId);
    const canManage = keys.has(PERM.memberManage);

    if (input.capacity !== undefined && !canManage && actorId !== userId) {
        throw forbidden("You don't have permission to do this");
    }

    let transferFromOwner = false;
    if (input.roleId !== undefined && input.roleId !== target.roleId) {
        if (!canManage) throw forbidden("You don't have permission to do this");
        const role = await prisma.role.findFirst({ where: { id: input.roleId, workspaceId }, select: roleSelect });
        if (!role) throw badRequest("That role does not exist in this workspace");
        if (target.role.systemKey === "owner") throw badRequest(OWNER_FIXED);
        if (role.systemKey === "owner") {
            const actor = await loadTarget(workspaceId, actorId);
            if (actor.role.systemKey !== "owner") throw forbidden("Only the owner can transfer ownership");
            transferFromOwner = true;
        }
    }

    await prisma.$transaction(async (tx) => {
        if (transferFromOwner) {
            const adminRole = await tx.role.findUniqueOrThrow({ where: { workspaceId_systemKey: { workspaceId, systemKey: "admin" } } });
            await tx.workspaceMember.update({ where: { userId_workspaceId: { userId: actorId, workspaceId } }, data: { roleId: adminRole.id } });
        }
        await tx.workspaceMember.update({
            where: { userId_workspaceId: { userId, workspaceId } },
            data: { roleId: input.roleId, capacity: input.capacity },
        });
    });
    return (await listMembers(workspaceId)).find((m) => m.userId === userId)!;
}

/**
 * Remove a member (member.manage), or leave (yourself). The owner can do neither.
 * Their open issues in the workspace are unassigned and they stop leading its projects.
 */
export async function removeMember(actorId: string, workspaceId: string, userId: string) {
    const keys = await getPermissions(actorId, workspaceId);
    if (actorId !== userId && !keys.has(PERM.memberManage)) throw forbidden("You don't have permission to do this");
    const target = await loadTarget(workspaceId, userId);
    if (target.role.systemKey === "owner") throw badRequest(OWNER_FIXED);

    return prisma.$transaction(async (tx) => {
        const inWorkspace = { project: { workspaceId } };
        const unassigned = await tx.task.updateMany({
            where: { ...inWorkspace, assigneeId: userId, status: { category: OPEN } },
            data: { assigneeId: null },
        });
        await tx.project.updateMany({ where: { workspaceId, leadId: userId }, data: { leadId: null } });
        await tx.projectMember.deleteMany({ where: { ...inWorkspace, userId } });
        await tx.projectFavorite.deleteMany({ where: { ...inWorkspace, userId } });
        await tx.workspaceMember.delete({ where: { userId_workspaceId: { userId, workspaceId } } });
        return { removed: userId, unassignedIssues: unassigned.count };
    });
}
