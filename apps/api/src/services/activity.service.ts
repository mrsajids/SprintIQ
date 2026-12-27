import prisma from "../lib/prisma.js";
import type { ActivityAction, Prisma } from "../generated/prisma/client.js";

type Tx = Prisma.TransactionClient;

export interface ActivityEntry {
    action: ActivityAction
    field?: string
    fromValue?: string | null
    toValue?: string | null
}

/** Writes activity rows for one issue inside the caller's transaction. */
export async function logActivity(
    tx: Tx,
    ctx: { workspaceId: string; projectId: string; taskId: string | null; actorId: string },
    entries: ActivityEntry[],
) {
    if (!entries.length) return;
    const { workspaceId, projectId, taskId, actorId } = ctx; // callers may pass a wider object
    await tx.activity.createMany({
        data: entries.map((e) => ({
            workspaceId,
            projectId,
            taskId,
            actorId,
            action: e.action,
            field: e.field ?? null,
            fromValue: e.fromValue ?? null,
            toValue: e.toValue ?? null,
        })),
    });
}

/** Newest first; the web app resolves ids in from/to values through the workspace config. */
export async function listTaskActivity(taskId: string) {
    return prisma.activity.findMany({
        where: { taskId },
        orderBy: { createdAt: "desc" },
        take: 200,
        include: { actor: { select: { id: true, name: true, avatarColor: true } } },
    });
}
