import prisma from "../lib/prisma.js";
import { getProjectForMember } from "./access.service.js";
import { listMilestones } from "./milestone.service.js";

/**
 * Everything the Gantt chart needs in one call: top-level issues (epics included,
 * subtasks left out) with dates and epic, milestones, the links between those
 * issues, and the sprints that have dates.
 */
export async function getTimeline(userId: string, projectId: string) {
    const project = await getProjectForMember(userId, projectId);
    const [p, tasks, milestones, sprints] = await Promise.all([
        prisma.project.findUniqueOrThrow({ where: { id: project.id }, select: { key: true } }),
        prisma.task.findMany({
            where: { projectId: project.id, parentId: null },
            orderBy: [{ rank: "asc" }, { id: "asc" }],
            take: 2000,
            select: {
                id: true, number: true, title: true, startDate: true, dueDate: true, estimate: true, epicId: true,
                type: { select: { id: true, name: true, icon: true, color: true, level: true } },
                status: { select: { id: true, name: true, category: true, color: true } },
                assignee: { select: { id: true, name: true, avatarColor: true } },
            },
        }),
        listMilestones(userId, project.id),
        prisma.sprint.findMany({
            where: { projectId: project.id, startDate: { not: null }, endDate: { not: null } },
            select: { id: true, name: true, status: true, startDate: true, endDate: true },
            orderBy: { startDate: "asc" },
        }),
    ]);
    const ids = tasks.map((t) => t.id);
    const dependencies = await prisma.dependency.findMany({
        where: { blockerId: { in: ids }, blockedId: { in: ids } },
        select: { id: true, blockerId: true, blockedId: true },
    });
    return {
        issues: tasks.map(({ number, ...t }) => ({ ...t, key: `${p.key}-${number}` })),
        milestones,
        dependencies,
        sprints,
    };
}
