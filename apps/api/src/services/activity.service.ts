import prisma from "../lib/prisma.js";
import type { ActivityAction, Prisma } from "../generated/prisma/client.js";
import { notifyActivity } from "./notification.service.js";

type Tx = Prisma.TransactionClient;

export interface ActivityEntry {
    action: ActivityAction
    field?: string
    fromValue?: string | null
    toValue?: string | null
    /** Who to notify, when the caller knows better than the default rules (not stored). */
    audience?: string[]
}

/** Writes activity rows for one issue inside the caller's transaction, and the notifications they cause. */
export async function logActivity(
    tx: Tx,
    ctx: { workspaceId: string; projectId: string; taskId: string | null; actorId: string },
    entries: ActivityEntry[],
) {
    if (!entries.length) return;
    const { workspaceId, projectId, taskId, actorId } = ctx; // callers may pass a wider object
    const rows = await tx.activity.createManyAndReturn({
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
        select: { id: true, action: true, field: true, fromValue: true, toValue: true },
    });
    // Match each returned row back to its entry by content, not by position.
    const audienceOf = (r: (typeof rows)[number]) =>
        entries.find((e) => e.audience && e.action === r.action && (e.fromValue ?? null) === r.fromValue && (e.toValue ?? null) === r.toValue)?.audience;
    await notifyActivity(tx, { workspaceId, taskId, actorId }, rows.map((r) => ({ ...r, audience: audienceOf(r) })));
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
