import prisma from "../lib/prisma.js";
import { notFound } from "../lib/errors.js";
import type { ActivityAction, NotificationType, Prisma } from "../generated/prisma/client.js";

type Tx = Prisma.TransactionClient;

/** A mention in a comment body, written by the web composer: `@[Name](userId)`. */
const MENTION = /@\[([^\]\n]{1,80})\]\(([a-z0-9]{10,40})\)/g;

export function mentionedIds(body: string) {
    return [...new Set([...body.matchAll(MENTION)].map((m) => m[2]))];
}

/** Plain text for previews: mentions become `@Name`. */
export const plainText = (body: string) => body.replace(MENTION, "@$1");

export interface ActivityRow {
    id: string
    action: ActivityAction
    field: string | null
    fromValue: string | null
    toValue: string | null
}

/**
 * Creates notifications for freshly logged activity, inside the same transaction.
 * - CREATED with an assignee, or ASSIGNED: the new assignee (ASSIGNED).
 * - STATUS_CHANGED: the reporter and the assignee.
 * - COMMENTED: people mentioned get MENTION; the assignee, reporter and earlier commenters get COMMENT.
 * - SPRINT_STARTED / SPRINT_COMPLETED: everyone with an issue in the sprint (`audience` when the caller knows better).
 * Nobody is notified of their own actions, and only current workspace members are notified.
 */
export async function notifyActivity(
    tx: Tx,
    ctx: { workspaceId: string; taskId: string | null; actorId: string },
    rows: (ActivityRow & { audience?: string[] })[],
) {
    const task = ctx.taskId
        ? await tx.task.findUnique({ where: { id: ctx.taskId }, select: { assigneeId: true, createdById: true } })
        : null;
    const out: { recipientId: string; activityId: string; type: NotificationType }[] = [];
    const add = (type: NotificationType, activityId: string, ids: (string | null | undefined)[]) => {
        for (const id of ids) if (id) out.push({ recipientId: id, activityId, type });
    };

    for (const row of rows) {
        switch (row.action) {
            case "CREATED":
                add("ASSIGNED", row.id, [task?.assigneeId]);
                break;
            case "ASSIGNED":
                add("ASSIGNED", row.id, [row.toValue]);
                break;
            case "STATUS_CHANGED":
                add("STATUS_CHANGED", row.id, [task?.createdById, task?.assigneeId]);
                break;
            case "COMMENTED": {
                const comment = row.toValue ? await tx.comment.findUnique({ where: { id: row.toValue }, select: { body: true } }) : null;
                const mentioned = comment ? mentionedIds(comment.body) : [];
                add("MENTION", row.id, mentioned);
                const earlier = ctx.taskId
                    ? await tx.comment.findMany({ where: { taskId: ctx.taskId }, select: { authorId: true }, distinct: ["authorId"] })
                    : [];
                add("COMMENT", row.id, [task?.assigneeId, task?.createdById, ...earlier.map((c) => c.authorId)].filter((id) => !id || !mentioned.includes(id)));
                break;
            }
            case "SPRINT_STARTED":
            case "SPRINT_COMPLETED": {
                const sprintId = row.action === "SPRINT_STARTED" ? row.toValue : row.fromValue;
                const audience = row.audience ?? (sprintId
                    ? (await tx.task.findMany({ where: { sprintId, assigneeId: { not: null } }, select: { assigneeId: true }, distinct: ["assigneeId"] })).map((t) => t.assigneeId)
                    : []);
                add("SPRINT", row.id, audience);
                break;
            }
        }
    }
    if (!out.length) return;

    const members = new Set(
        (await tx.workspaceMember.findMany({
            where: { workspaceId: ctx.workspaceId, userId: { in: [...new Set(out.map((n) => n.recipientId))] } },
            select: { userId: true },
        })).map((m) => m.userId),
    );
    // One notification per person per activity row (a mention wins over a plain comment notice).
    const seen = new Set<string>();
    const data = out.filter((n) => {
        const k = `${n.recipientId}:${n.activityId}`;
        if (n.recipientId === ctx.actorId || !members.has(n.recipientId) || seen.has(k)) return false;
        seen.add(k);
        return true;
    });
    if (data.length) await tx.notification.createMany({ data });
}

/* ---------------------------------- Read ---------------------------------- */

const PAGE = 30;

/** The user's notifications in one workspace, newest first, with what the client needs to show them. */
export async function listNotifications(userId: string, workspaceId: string, opts: { unread?: boolean; cursor?: string; limit?: number }) {
    const take = Math.min(opts.limit ?? PAGE, 100);
    const where: Prisma.NotificationWhereInput = { recipientId: userId, activity: { workspaceId }, ...(opts.unread && { readAt: null }) };
    const rows = await prisma.notification.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: take + 1,
        ...(opts.cursor && { cursor: { id: opts.cursor }, skip: 1 }),
        include: {
            activity: {
                include: {
                    actor: { select: { id: true, name: true, avatarColor: true } },
                    task: { select: { id: true, number: true, title: true } },
                    project: { select: { id: true, key: true, name: true } },
                },
            },
        },
    });
    const page = rows.slice(0, take);

    // Resolve ids into names in a few batch queries.
    const ids = (pick: (a: ActivityRow) => string | null, types: NotificationType[]) =>
        [...new Set(page.filter((n) => types.includes(n.type)).map((n) => pick(n.activity!)).filter((v): v is string => !!v))];
    const [statuses, comments, sprints] = await Promise.all([
        prisma.workflowStatus.findMany({ where: { id: { in: ids((a) => a.toValue, ["STATUS_CHANGED"]) } }, select: { id: true, name: true, category: true, color: true } }),
        prisma.comment.findMany({ where: { id: { in: ids((a) => a.toValue, ["COMMENT", "MENTION"]) } }, select: { id: true, body: true } }),
        prisma.sprint.findMany({
            where: { id: { in: ids((a) => (a.action === "SPRINT_STARTED" ? a.toValue : a.fromValue), ["SPRINT"]) } },
            select: { id: true, name: true },
        }),
    ]);
    const status = new Map(statuses.map((s) => [s.id, s]));
    const comment = new Map(comments.map((c) => [c.id, plainText(c.body)]));
    const sprint = new Map(sprints.map((s) => [s.id, s.name]));

    const items = page.map(({ id, type, readAt, createdAt, activity }) => {
        const a = activity!;
        const sprintId = a.action === "SPRINT_STARTED" ? a.toValue : a.fromValue;
        return {
            id,
            type,
            readAt,
            createdAt,
            action: a.action,
            actor: a.actor,
            project: a.project,
            issue: a.task && a.project ? { id: a.task.id, key: `${a.project.key}-${a.task.number}`, title: a.task.title } : null,
            status: type === "STATUS_CHANGED" && a.toValue ? status.get(a.toValue) ?? null : null,
            excerpt: (type === "COMMENT" || type === "MENTION") && a.toValue ? comment.get(a.toValue)?.slice(0, 160) ?? null : null,
            sprint: type === "SPRINT" && sprintId ? { id: sprintId, name: sprint.get(sprintId) ?? "a sprint" } : null,
        };
    });
    return { items, nextCursor: rows.length > take ? page[page.length - 1].id : null };
}

export async function unreadCount(userId: string, workspaceId: string) {
    return { count: await prisma.notification.count({ where: { recipientId: userId, readAt: null, activity: { workspaceId } } }) };
}

export async function markRead(userId: string, notificationId: string) {
    const { count } = await prisma.notification.updateMany({ where: { id: notificationId, recipientId: userId, readAt: null }, data: { readAt: new Date() } });
    if (!count && !(await prisma.notification.findFirst({ where: { id: notificationId, recipientId: userId }, select: { id: true } }))) {
        throw notFound("Notification not found");
    }
    return { read: notificationId };
}

export async function markAllRead(userId: string, workspaceId: string) {
    const { count } = await prisma.notification.updateMany({
        where: { recipientId: userId, readAt: null, activity: { workspaceId } },
        data: { readAt: new Date() },
    });
    return { read: count };
}
