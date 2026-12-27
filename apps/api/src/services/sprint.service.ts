import prisma from "../lib/prisma.js";
import { badRequest, conflict, notFound } from "../lib/errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import {
    END_BEFORE_START,
    type CompleteSprintData,
    type CreateSprintData,
    type StartSprintData,
    type UpdateSprintData,
} from "../schemas/sprint.schemas.js";
import { PERM, getProjectForMember, requirePermission } from "./access.service.js";
import { logActivity } from "./activity.service.js";

type Tx = Prisma.TransactionClient;
const DAY = 86_400_000;
const FINISHED = ["DONE", "CANCELED"] as const;
const STATUS_ORDER = { ACTIVE: 0, PLANNED: 1, COMPLETED: 2 } as const;

/** Top-level issues only: subtasks follow their parent and are not counted twice. */
const topLevel = (sprintId: string): Prisma.TaskWhereInput => ({ sprintId, parentId: null });

async function sprintLength(tx: Tx | typeof prisma, workspaceId: string) {
    const settings = await tx.workspaceSetting.findUnique({ where: { workspaceId }, select: { defaultSprintDays: true } });
    return settings?.defaultSprintDays ?? 14;
}

/** Sprint plus issue counts and points (done = DONE or CANCELED). */
export async function withStats<T extends { id: string }>(sprints: T[]) {
    if (!sprints.length) return [];
    const rows = await prisma.task.findMany({
        where: { sprintId: { in: sprints.map((s) => s.id) }, parentId: null },
        select: { sprintId: true, estimate: true, status: { select: { category: true } } },
    });
    return sprints.map((s) => {
        const mine = rows.filter((r) => r.sprintId === s.id);
        const done = mine.filter((r) => (FINISHED as readonly string[]).includes(r.status.category));
        const points = (list: typeof mine) => list.reduce((sum, r) => sum + (r.estimate ?? 0), 0);
        return { ...s, issueCount: mine.length, doneCount: done.length, points: points(mine), donePoints: points(done) };
    });
}

/** Every caller changes the sprint, so this requires sprint.manage on its project. */
async function loadSprint(userId: string, sprintId: string) {
    const sprint = await prisma.sprint.findUnique({
        where: { id: sprintId },
        include: { project: { select: { id: true, key: true, workspaceId: true } } },
    });
    if (!sprint) throw notFound("Sprint not found");
    await requirePermission(userId, sprint.project.workspaceId, PERM.sprintManage, sprint.project.id);
    return sprint;
}

const sprintDto = async (id: string) => (await withStats([await prisma.sprint.findUniqueOrThrow({ where: { id } })]))[0];

/* ---------------------------------- List ---------------------------------- */

/** Active first, then planned (soonest first), then completed (latest first). */
export async function getProjectSprints(userId: string, projectId: string) {
    const project = await getProjectForMember(userId, projectId);
    const sprints = await prisma.sprint.findMany({ where: { projectId: project.id }, orderBy: { createdAt: "asc" } });
    const time = (d: Date | null) => d?.getTime() ?? Number.MAX_SAFE_INTEGER;
    sprints.sort((a, b) => {
        if (a.status !== b.status) return STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
        if (a.status === "COMPLETED") return time(b.completedAt) - time(a.completedAt);
        return time(a.startDate) - time(b.startDate) || a.createdAt.getTime() - b.createdAt.getTime();
    });
    return withStats(sprints);
}

/* --------------------------------- Create --------------------------------- */

export async function createSprint(userId: string, projectId: string, input: CreateSprintData) {
    const { id } = await getProjectForMember(userId, projectId, PERM.sprintManage);

    const created = await prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT 1 FROM "Project" WHERE id = ${id} FOR UPDATE`;
        const project = await tx.project.findUniqueOrThrow({ where: { id }, select: { key: true, workspaceId: true } });
        const [count, last, days] = await Promise.all([
            tx.sprint.count({ where: { projectId: id } }),
            tx.sprint.findFirst({ where: { projectId: id, status: { not: "COMPLETED" }, endDate: { not: null } }, orderBy: { endDate: "desc" } }),
            sprintLength(tx, project.workspaceId),
        ]);
        // Default dates: start the day after the latest open sprint ends (or today), run the workspace's length.
        const startDate = input.startDate ?? (last?.endDate ? new Date(last.endDate.getTime() + DAY) : startOfToday());
        const endDate = input.endDate ?? new Date(startDate.getTime() + days * DAY);
        if (endDate < startDate) throw badRequest(END_BEFORE_START);

        const active = input.status === "ACTIVE";
        if (active) await assertNoActiveSprint(tx, id);
        const sprint = await tx.sprint.create({
            data: {
                projectId: id,
                name: input.name ?? `${project.key} Sprint ${count + 1}`,
                goal: input.goal ?? null,
                status: active ? "ACTIVE" : "PLANNED",
                startDate,
                endDate,
                committedPoints: active ? 0 : null,
            },
        });
        if (active) {
            await logActivity(tx, { workspaceId: project.workspaceId, projectId: id, taskId: null, actorId: userId }, [
                { action: "SPRINT_STARTED", field: "sprintId", toValue: sprint.id },
            ]);
        }
        return sprint;
    });
    return sprintDto(created.id);
}

function startOfToday() {
    const d = new Date();
    d.setUTCHours(0, 0, 0, 0);
    return d;
}

async function assertNoActiveSprint(tx: Tx, projectId: string) {
    const active = await tx.sprint.findFirst({ where: { projectId, status: "ACTIVE" }, select: { name: true } });
    if (active) throw conflict(`${active.name} is already active; complete it first`);
}

/* --------------------------------- Update --------------------------------- */

export async function updateSprint(userId: string, sprintId: string, input: UpdateSprintData) {
    const sprint = await loadSprint(userId, sprintId);
    if (sprint.status === "COMPLETED" && (input.startDate !== undefined || input.endDate !== undefined)) {
        throw badRequest("A completed sprint's dates can no longer change");
    }

    // Compare against the stored date for whichever side is not being changed.
    const start = input.startDate !== undefined ? input.startDate : sprint.startDate;
    const end = input.endDate !== undefined ? input.endDate : sprint.endDate;
    if (start && end && end < start) throw badRequest(END_BEFORE_START);
    if (sprint.status === "ACTIVE" && (!start || !end)) throw badRequest("An active sprint needs a start and an end date");

    await prisma.sprint.update({
        where: { id: sprintId },
        data: { name: input.name, goal: input.goal, startDate: input.startDate, endDate: input.endDate },
    });
    return sprintDto(sprintId);
}

/* --------------------------------- Delete --------------------------------- */

/** Only planned sprints; their issues go back to the backlog. */
export async function deleteSprint(userId: string, sprintId: string) {
    const sprint = await loadSprint(userId, sprintId);
    if (sprint.status !== "PLANNED") {
        throw badRequest(sprint.status === "ACTIVE" ? "Complete the sprint before deleting it" : "Completed sprints are kept for reports");
    }
    const moved = await prisma.$transaction(async (tx) => {
        const { count } = await tx.task.updateMany({ where: { sprintId }, data: { sprintId: null } });
        await tx.sprint.delete({ where: { id: sprintId } });
        return count;
    });
    return { deleted: sprintId, movedToBacklog: moved };
}

/* ---------------------------------- Start --------------------------------- */

/** PLANNED → ACTIVE. One active sprint per project; snapshots the committed points. */
export async function startSprint(userId: string, sprintId: string, input: StartSprintData) {
    const sprint = await loadSprint(userId, sprintId);
    if (sprint.status !== "PLANNED") throw badRequest(sprint.status === "ACTIVE" ? "The sprint is already active" : "A completed sprint cannot restart");

    await prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT 1 FROM "Project" WHERE id = ${sprint.projectId} FOR UPDATE`;
        await assertNoActiveSprint(tx, sprint.projectId);

        const startDate = input.startDate ?? sprint.startDate ?? startOfToday();
        const days = await sprintLength(tx, sprint.project.workspaceId);
        const endDate = input.endDate ?? sprint.endDate ?? new Date(startDate.getTime() + days * DAY);
        if (endDate < startDate) throw badRequest(END_BEFORE_START);

        const points = await tx.task.aggregate({ where: topLevel(sprintId), _sum: { estimate: true } });
        await tx.sprint.update({
            where: { id: sprintId },
            data: { status: "ACTIVE", startDate, endDate, goal: input.goal, committedPoints: points._sum.estimate ?? 0 },
        });
        await logActivity(tx, { workspaceId: sprint.project.workspaceId, projectId: sprint.projectId, taskId: null, actorId: userId }, [
            { action: "SPRINT_STARTED", field: "sprintId", toValue: sprintId },
        ]);
    });
    return sprintDto(sprintId);
}

/* -------------------------------- Complete -------------------------------- */

/**
 * ACTIVE → COMPLETED. Unfinished top-level issues (and their subtasks) move to the
 * backlog, the next planned sprint (created if there is none), or a chosen planned sprint.
 */
export async function completeSprint(userId: string, sprintId: string, input: CompleteSprintData) {
    const sprint = await loadSprint(userId, sprintId);
    if (sprint.status !== "ACTIVE") throw badRequest("Only an active sprint can be completed");

    const result = await prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT 1 FROM "Project" WHERE id = ${sprint.projectId} FOR UPDATE`;

        let targetId: string | null = null;
        if (input.moveTo === "next") {
            const next = await tx.sprint.findFirst({ where: { projectId: sprint.projectId, status: "PLANNED" }, orderBy: [{ startDate: "asc" }, { createdAt: "asc" }] });
            targetId = next?.id ?? null;
            if (!targetId) {
                const count = await tx.sprint.count({ where: { projectId: sprint.projectId } });
                const days = await sprintLength(tx, sprint.project.workspaceId);
                const start = new Date(Math.max(Date.now(), (sprint.endDate?.getTime() ?? 0) + DAY));
                start.setUTCHours(0, 0, 0, 0);
                targetId = (await tx.sprint.create({
                    data: { projectId: sprint.projectId, name: `${sprint.project.key} Sprint ${count + 1}`, startDate: start, endDate: new Date(start.getTime() + days * DAY) },
                })).id;
            }
        } else if (input.moveTo !== "backlog") {
            const target = await tx.sprint.findUnique({ where: { id: input.moveTo }, select: { projectId: true, status: true } });
            if (!target || target.projectId !== sprint.projectId) throw badRequest("The target sprint must be in the same project");
            if (target.status !== "PLANNED") throw badRequest("Unfinished issues can only move to a planned sprint");
            targetId = input.moveTo;
        }

        // Everyone with work in the sprint hears that it ended, including people whose issues move on.
        const audience = (await tx.task.findMany({ where: { sprintId, assigneeId: { not: null } }, select: { assigneeId: true }, distinct: ["assigneeId"] }))
            .map((t) => t.assigneeId!);
        const unfinished = await tx.task.findMany({
            where: { ...topLevel(sprintId), status: { category: { notIn: [...FINISHED] } } },
            select: { id: true },
        });
        const ids = unfinished.map((t) => t.id);
        if (ids.length) {
            await tx.task.updateMany({ where: { OR: [{ id: { in: ids } }, { parentId: { in: ids } }] }, data: { sprintId: targetId } });
        }
        await tx.sprint.update({ where: { id: sprintId }, data: { status: "COMPLETED", completedAt: new Date() } });

        const ctx = { workspaceId: sprint.project.workspaceId, projectId: sprint.projectId, actorId: userId };
        await logActivity(tx, { ...ctx, taskId: null }, [{ action: "SPRINT_COMPLETED", field: "sprintId", fromValue: sprintId, toValue: targetId, audience }]);
        for (const id of ids) {
            await logActivity(tx, { ...ctx, taskId: id }, [{ action: "MOVED_TO_SPRINT", field: "sprintId", fromValue: sprintId, toValue: targetId }]);
        }
        return { moved: ids.length, movedTo: targetId };
    });

    return { sprint: await sprintDto(sprintId), ...result };
}
