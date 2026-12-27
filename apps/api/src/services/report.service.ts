import prisma from "../lib/prisma.js";
import { badRequest, notFound } from "../lib/errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import { getProjectForMember } from "./access.service.js";
import { withStats } from "./sprint.service.js";

const DAY = 86_400_000;
const FINISHED = ["DONE", "CANCELED"];

type Change = { at: number; from: string | null; to: string | null };

/** Value at time t from a sorted change log: last change before t, else the first change's "from", else now. */
function valueAt(changes: Change[], t: number, current: string | null) {
    let before: Change | undefined;
    for (const c of changes) {
        if (c.at <= t) before = c;
        else return before ? before.to : c.from;
    }
    return before ? before.to : current;
}

const endOfDay = (d: Date) => {
    const x = new Date(d);
    x.setUTCHours(23, 59, 59, 999);
    return x.getTime();
};

/**
 * Burndown of one sprint, rebuilt from activity: for each day, the points of the
 * top-level issues that were in the sprint and not finished at the end of that day.
 * Estimates are today's (estimate changes are not replayed). Ideal runs from the
 * committed points to 0 across the sprint's dates.
 */
export async function getBurndown(userId: string, projectId: string, sprintId?: string) {
    const project = await getProjectForMember(userId, projectId);
    const sprint = sprintId
        ? await prisma.sprint.findFirst({ where: { id: sprintId, projectId: project.id } })
        : await prisma.sprint.findFirst({ where: { projectId: project.id, status: "ACTIVE" } });
    if (sprintId && !sprint) throw notFound("Sprint not found");
    if (!sprint) return null;
    if (sprint.status === "PLANNED" || !sprint.startDate || !sprint.endDate) throw badRequest("Sprint has not started");

    // Every issue that is, or ever was, in this sprint.
    const moves = await prisma.activity.findMany({
        where: { projectId: project.id, taskId: { not: null }, field: "sprintId", OR: [{ fromValue: sprint.id }, { toValue: sprint.id }] },
        select: { taskId: true },
    });
    const ids = [...new Set(moves.map((m) => m.taskId!))];
    const tasks = await prisma.task.findMany({
        where: { parentId: null, type: { level: { not: "EPIC" } }, OR: [{ sprintId: sprint.id }, { id: { in: ids } }] },
        select: { id: true, estimate: true, sprintId: true, statusId: true, createdAt: true },
    });
    const log = await prisma.activity.findMany({
        where: { taskId: { in: tasks.map((t) => t.id) }, OR: [{ field: "sprintId" }, { action: "STATUS_CHANGED" }] },
        select: { taskId: true, field: true, action: true, fromValue: true, toValue: true, createdAt: true },
        orderBy: { createdAt: "asc" },
    });
    const statuses = await prisma.workflowStatus.findMany({
        where: { id: { in: [...new Set([...tasks.map((t) => t.statusId), ...log.flatMap((l) => (l.action === "STATUS_CHANGED" ? [l.fromValue, l.toValue] : []))].filter(Boolean) as string[])] } },
        select: { id: true, category: true },
    });
    const finished = new Set(statuses.filter((s) => FINISHED.includes(s.category)).map((s) => s.id));

    const changes = (taskId: string, status: boolean): Change[] =>
        log
            .filter((l) => l.taskId === taskId && (status ? l.action === "STATUS_CHANGED" : l.field === "sprintId" && l.action !== "STATUS_CHANGED"))
            .map((l) => ({ at: l.createdAt.getTime(), from: l.fromValue, to: l.toValue }));
    const history = tasks.map((t) => ({ ...t, sprints: changes(t.id, false), states: changes(t.id, true) }));

    const remainingAt = (t: number) =>
        history.reduce((sum, h) => {
            if (h.createdAt.getTime() > t) return sum;
            if (valueAt(h.sprints, t, h.sprintId) !== sprint.id) return sum;
            const status = valueAt(h.states, t, h.statusId);
            return status && finished.has(status) ? sum : sum + (h.estimate ?? 0);
        }, 0);

    const start = new Date(sprint.startDate);
    start.setUTCHours(0, 0, 0, 0);
    const last = new Date(sprint.endDate);
    last.setUTCHours(0, 0, 0, 0);
    const days = Math.max(1, Math.round((last.getTime() - start.getTime()) / DAY) + 1);
    const stop = Math.min(sprint.completedAt?.getTime() ?? Date.now(), endOfDay(sprint.endDate));
    const committed = sprint.committedPoints ?? remainingAt(sprint.startDate.getTime());

    const points = [];
    for (let i = 0; i < days; i++) {
        const dayStart = start.getTime() + i * DAY;
        const ideal = days === 1 ? 0 : Math.round(committed * (1 - i / (days - 1)) * 10) / 10;
        // Day 0 is measured at sprint start; later days at their end (or now, for today).
        const at = i === 0 ? sprint.startDate.getTime() : Math.min(dayStart + DAY - 1, stop);
        const actual = dayStart > stop ? null : remainingAt(at);
        points.push({ date: new Date(dayStart).toISOString().slice(0, 10), ideal, remaining: actual });
    }

    return {
        sprint: { id: sprint.id, name: sprint.name, status: sprint.status, startDate: sprint.startDate, endDate: sprint.endDate, completedAt: sprint.completedAt },
        committedPoints: committed,
        points,
    };
}

/** Committed vs completed points of the last six completed sprints, oldest first. */
export async function getVelocity(userId: string, projectId: string) {
    const project = await getProjectForMember(userId, projectId);
    const sprints = await prisma.sprint.findMany({
        where: { projectId: project.id, status: "COMPLETED" },
        orderBy: { completedAt: "desc" },
        take: 6,
    });
    const rows = await withStats(sprints.reverse());
    const list = rows.map((s) => ({
        id: s.id,
        name: s.name,
        startDate: s.startDate,
        endDate: s.endDate,
        completedAt: s.completedAt,
        committed: s.committedPoints ?? 0,
        // Unfinished issues leave a sprint when it completes, so what stays is what was finished.
        completed: s.donePoints,
    }));
    const average = list.length ? Math.round((list.reduce((sum, s) => sum + s.completed, 0) / list.length) * 10) / 10 : 0;
    return { sprints: list, average };
}

/** Open issues (not epics, top-level) grouped four ways, with counts and points. */
export async function getBreakdown(userId: string, projectId: string) {
    const project = await getProjectForMember(userId, projectId);
    const where: Prisma.TaskWhereInput = {
        projectId: project.id,
        parentId: null,
        type: { level: { not: "EPIC" } },
        status: { category: { notIn: ["DONE", "CANCELED"] } },
    };
    const tasks = await prisma.task.findMany({
        where,
        select: {
            estimate: true,
            status: { select: { id: true, name: true, color: true, category: true, position: true } },
            type: { select: { id: true, name: true, color: true, icon: true, position: true } },
            priority: { select: { id: true, name: true, color: true, position: true } },
            assignee: { select: { id: true, name: true, avatarColor: true } },
        },
    });

    type Group = { id: string | null; name: string; color: string | null; count: number; points: number; order: number };
    const group = (pick: (t: (typeof tasks)[number]) => Omit<Group, "count" | "points">) => {
        const map = new Map<string | null, Group>();
        for (const t of tasks) {
            const g = pick(t);
            const row = map.get(g.id) ?? { ...g, count: 0, points: 0 };
            row.count += 1;
            row.points += t.estimate ?? 0;
            map.set(g.id, row);
        }
        return [...map.values()];
    };
    const byOrder = (list: Group[]) => list.sort((a, b) => a.order - b.order).map(({ order: _o, ...g }) => g);
    const byCount = (list: Group[]) => list.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).map(({ order: _o, ...g }) => g);

    return {
        total: tasks.length,
        points: tasks.reduce((sum, t) => sum + (t.estimate ?? 0), 0),
        status: byOrder(group((t) => ({ id: t.status.id, name: t.status.name, color: t.status.color, order: t.status.position }))),
        type: byOrder(group((t) => ({ id: t.type.id, name: t.type.name, color: t.type.color, order: t.type.position }))),
        priority: byOrder(group((t) => ({ id: t.priority?.id ?? null, name: t.priority?.name ?? "No priority", color: t.priority?.color ?? null, order: t.priority?.position ?? 999 }))),
        assignee: byCount(group((t) => ({ id: t.assignee?.id ?? null, name: t.assignee?.name ?? "Unassigned", color: t.assignee?.avatarColor ?? null, order: 0 }))),
    };
}
