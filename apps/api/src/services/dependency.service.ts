import prisma from "../lib/prisma.js";
import { badRequest, conflict, notFound } from "../lib/errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import type { AddDependencyData } from "../schemas/timeline.schemas.js";
import { PERM, assertWorkspaceMember, requirePermission } from "./access.service.js";
import { logActivity } from "./activity.service.js";

type Tx = Prisma.TransactionClient;

const ref = {
    id: true,
    number: true,
    title: true,
    project: { select: { key: true } },
    status: { select: { name: true, category: true, color: true } },
} satisfies Prisma.TaskSelect;
type Ref = Prisma.TaskGetPayload<{ select: typeof ref }>;

const toRef = (dependencyId: string, t: Ref) => ({
    dependencyId,
    id: t.id,
    key: `${t.project.key}-${t.number}`,
    title: t.title,
    statusName: t.status.name,
    statusCategory: t.status.category,
    statusColor: t.status.color,
});

async function loadTask(userId: string, taskId: string, edit: boolean) {
    const task = await prisma.task.findUnique({
        where: { id: taskId },
        select: { id: true, number: true, projectId: true, project: { select: { key: true, workspaceId: true } } },
    });
    if (!task) throw notFound("Task not found");
    if (edit) await requirePermission(userId, task.project.workspaceId, PERM.issueEdit, task.projectId);
    else await assertWorkspaceMember(userId, task.project.workspaceId);
    return task;
}

export async function listDependencies(userId: string, taskId: string) {
    await loadTask(userId, taskId, false);
    const [blockedBy, blocks] = await Promise.all([
        prisma.dependency.findMany({ where: { blockedId: taskId }, select: { id: true, blocker: { select: ref } }, orderBy: { createdAt: "asc" } }),
        prisma.dependency.findMany({ where: { blockerId: taskId }, select: { id: true, blocked: { select: ref } }, orderBy: { createdAt: "asc" } }),
    ]);
    return {
        blockedBy: blockedBy.map((d) => toRef(d.id, d.blocker)),
        blocks: blocks.map((d) => toRef(d.id, d.blocked)),
    };
}

/** True when `from` already blocks `to`, directly or through a chain, inside the workspace. */
async function reaches(tx: Tx, workspaceId: string, from: string, to: string) {
    const edges = await tx.dependency.findMany({
        where: { blocker: { project: { workspaceId } } },
        select: { blockerId: true, blockedId: true },
    });
    const next = new Map<string, string[]>();
    for (const e of edges) next.set(e.blockerId, [...(next.get(e.blockerId) ?? []), e.blockedId]);
    const seen = new Set([from]);
    const queue = [from];
    while (queue.length) {
        const id = queue.shift()!;
        if (id === to) return true;
        for (const n of next.get(id) ?? []) if (!seen.has(n)) (seen.add(n), queue.push(n));
    }
    return false;
}

/**
 * Links two issues of one workspace. Refuses self-links, duplicates and cycles
 * (A blocks B blocks A). Needs issue.edit on the issue in the URL; the other
 * issue only has to be in the same workspace. Logged on both issues.
 */
export async function addDependency(userId: string, taskId: string, input: AddDependencyData) {
    const task = await loadTask(userId, taskId, true);
    const otherId = (input.blockedBy ?? input.blocks)!;
    if (otherId === taskId) throw badRequest("An issue cannot block itself");
    const other = await prisma.task.findUnique({
        where: { id: otherId },
        select: { id: true, number: true, projectId: true, project: { select: { key: true, workspaceId: true } } },
    });
    if (!other || other.project.workspaceId !== task.project.workspaceId) throw notFound("Issue not found");

    const [blocker, blocked] = input.blockedBy ? [other, task] : [task, other];
    const key = (t: typeof task) => `${t.project.key}-${t.number}`;
    const workspaceId = task.project.workspaceId;

    return prisma.$transaction(async (tx) => {
        // One writer per workspace at a time, so two links cannot form a cycle together.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"dependency:" + workspaceId}))`;
        if (await tx.dependency.findUnique({ where: { blockerId_blockedId: { blockerId: blocker.id, blockedId: blocked.id } } }))
            throw conflict(`${key(blocker)} already blocks ${key(blocked)}`);
        if (await reaches(tx, workspaceId, blocked.id, blocker.id))
            throw conflict(`${key(blocked)} already blocks ${key(blocker)}, directly or through other issues, so this link would make a loop`);

        const dep = await tx.dependency.create({ data: { blockerId: blocker.id, blockedId: blocked.id } });
        const base = { workspaceId, actorId: userId };
        await logActivity(tx, { ...base, projectId: blocked.projectId, taskId: blocked.id }, [{ action: "UPDATED", field: "blockedBy", toValue: key(blocker) }]);
        await logActivity(tx, { ...base, projectId: blocker.projectId, taskId: blocker.id }, [{ action: "UPDATED", field: "blocks", toValue: key(blocked) }]);
        return { id: dep.id, blockerId: blocker.id, blockedId: blocked.id };
    });
}

/** Removes a link that involves the issue in the URL; needs issue.edit on that issue. */
export async function removeDependency(userId: string, taskId: string, dependencyId: string) {
    const task = await loadTask(userId, taskId, true);
    const dep = await prisma.dependency.findUnique({
        where: { id: dependencyId },
        include: {
            blocker: { select: { id: true, number: true, projectId: true, project: { select: { key: true } } } },
            blocked: { select: { id: true, number: true, projectId: true, project: { select: { key: true } } } },
        },
    });
    if (!dep || (dep.blockerId !== taskId && dep.blockedId !== taskId)) throw notFound("Dependency not found");
    const key = (t: typeof dep.blocker) => `${t.project.key}-${t.number}`;

    await prisma.$transaction(async (tx) => {
        await tx.dependency.delete({ where: { id: dep.id } });
        const base = { workspaceId: task.project.workspaceId, actorId: userId };
        await logActivity(tx, { ...base, projectId: dep.blocked.projectId, taskId: dep.blockedId }, [{ action: "UPDATED", field: "blockedBy", fromValue: key(dep.blocker) }]);
        await logActivity(tx, { ...base, projectId: dep.blocker.projectId, taskId: dep.blockerId }, [{ action: "UPDATED", field: "blocks", fromValue: key(dep.blocked) }]);
    });
    return { deleted: dep.id };
}
