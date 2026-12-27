import prisma from "../lib/prisma.js";
import type { ActivityAction, Prisma } from "../generated/prisma/client.js";
import { withStats } from "./sprint.service.js";
import { plainText } from "./notification.service.js";

const DAY = 86_400_000;
const OPEN = { category: { notIn: ["DONE", "CANCELED"] } } as Prisma.WorkflowStatusWhereInput;
/** The feed shows what people did; field-by-field edits and sprint moves would drown it. */
const FEED: ActivityAction[] = ["CREATED", "STATUS_CHANGED", "ASSIGNED", "COMMENTED", "SPRINT_STARTED", "SPRINT_COMPLETED", "DELETED"];

/**
 * The dashboard in one call (membership is checked by middleware):
 * - stats over issues (not epics) in active projects;
 * - the active sprint of each active project, with counts, points and dates;
 * - the latest activity, resolved to names.
 * "My work" and workload come from the issues and members endpoints.
 */
export async function getDashboard(workspaceId: string) {
    const now = Date.now();
    const today = new Date(now);
    today.setUTCHours(0, 0, 0, 0);
    const issues: Prisma.TaskWhereInput = { project: { workspaceId, archivedAt: null }, type: { level: { not: "EPIC" } } };

    const [open, inProgress, overdue, doneLast7, donePrev7, sprints, activity] = await Promise.all([
        prisma.task.count({ where: { ...issues, status: OPEN } }),
        prisma.task.count({ where: { ...issues, status: { category: { in: ["IN_PROGRESS", "REVIEW"] } } } }),
        prisma.task.count({ where: { ...issues, status: OPEN, dueDate: { lt: today } } }),
        prisma.task.count({ where: { ...issues, completedAt: { gte: new Date(now - 7 * DAY) } } }),
        prisma.task.count({ where: { ...issues, completedAt: { gte: new Date(now - 14 * DAY), lt: new Date(now - 7 * DAY) } } }),
        prisma.sprint.findMany({
            where: { status: "ACTIVE", project: { workspaceId, archivedAt: null } },
            include: { project: { select: { id: true, key: true, name: true, color: true, icon: true } } },
            orderBy: { endDate: "asc" },
        }),
        prisma.activity.findMany({
            where: { workspaceId, action: { in: FEED } },
            orderBy: { createdAt: "desc" },
            take: 20,
            include: {
                actor: { select: { id: true, name: true, avatarColor: true } },
                task: { select: { id: true, number: true, title: true } },
                project: { select: { id: true, key: true, name: true } },
            },
        }),
    ]);

    // Resolve ids in activity values with one query per kind.
    const values = (actions: ActivityAction[], pick: "toValue" | "fromValue") =>
        [...new Set(activity.filter((a) => actions.includes(a.action)).map((a) => a[pick]).filter((v): v is string => !!v))];
    const [statuses, users, sprintNames, comments] = await Promise.all([
        prisma.workflowStatus.findMany({ where: { id: { in: values(["STATUS_CHANGED"], "toValue") } }, select: { id: true, name: true, category: true, color: true } }),
        prisma.user.findMany({ where: { id: { in: values(["ASSIGNED"], "toValue") } }, select: { id: true, name: true, avatarColor: true } }),
        prisma.sprint.findMany({ where: { id: { in: [...values(["SPRINT_STARTED"], "toValue"), ...values(["SPRINT_COMPLETED"], "fromValue")] } }, select: { id: true, name: true } }),
        prisma.comment.findMany({ where: { id: { in: values(["COMMENTED"], "toValue") } }, select: { id: true, body: true } }),
    ]);
    const byId = <T extends { id: string }>(rows: T[]) => new Map(rows.map((r) => [r.id, r]));
    const [status, user, sprint, comment] = [byId(statuses), byId(users), byId(sprintNames), byId(comments)];

    return {
        stats: { open, inProgress, overdue, doneLast7, donePrev7 },
        activeSprints: (await withStats(sprints)).map((s) => ({
            id: s.id, name: s.name, goal: s.goal, startDate: s.startDate, endDate: s.endDate, committedPoints: s.committedPoints,
            project: s.project, issueCount: s.issueCount, doneCount: s.doneCount, points: s.points, donePoints: s.donePoints,
        })),
        activity: activity.map((a) => ({
            id: a.id,
            action: a.action,
            createdAt: a.createdAt,
            actor: a.actor,
            project: a.project,
            issue: a.task && a.project ? { id: a.task.id, key: `${a.project.key}-${a.task.number}`, title: a.task.title } : null,
            // DELETED keeps the old key and title in its values.
            deleted: a.action === "DELETED" ? { key: a.fromValue, title: a.toValue } : null,
            status: a.action === "STATUS_CHANGED" && a.toValue ? status.get(a.toValue) ?? null : null,
            assignee: a.action === "ASSIGNED" ? (a.toValue ? user.get(a.toValue) ?? null : null) : undefined,
            sprint: a.action === "SPRINT_STARTED" || a.action === "SPRINT_COMPLETED" ? sprint.get((a.action === "SPRINT_STARTED" ? a.toValue : a.fromValue) ?? "") ?? null : null,
            excerpt: a.action === "COMMENTED" && a.toValue ? (comment.get(a.toValue) ? plainText(comment.get(a.toValue)!.body).slice(0, 140) : null) : null,
        })),
    };
}
