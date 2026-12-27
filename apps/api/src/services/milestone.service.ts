import prisma from "../lib/prisma.js";
import { notFound } from "../lib/errors.js";
import type { CreateMilestoneData, UpdateMilestoneData } from "../schemas/timeline.schemas.js";
import { PERM, assertWorkspaceMember, getProjectForMember, requirePermission } from "./access.service.js";

const dto = ({ id, projectId, name, date, completedAt }: { id: string; projectId: string; name: string; date: Date; completedAt: Date | null }) =>
    ({ id, projectId, name, date, completedAt });

/** Any member reads; changes need project.edit on the milestone's project. */
async function loadMilestone(userId: string, id: string, edit: boolean) {
    const m = await prisma.milestone.findUnique({ where: { id }, include: { project: { select: { workspaceId: true } } } });
    if (!m) throw notFound("Milestone not found");
    if (edit) await requirePermission(userId, m.project.workspaceId, PERM.projectEdit, m.projectId);
    else await assertWorkspaceMember(userId, m.project.workspaceId);
    return m;
}

export async function listMilestones(userId: string, projectId: string) {
    const project = await getProjectForMember(userId, projectId);
    const rows = await prisma.milestone.findMany({ where: { projectId: project.id }, orderBy: [{ date: "asc" }, { createdAt: "asc" }] });
    return rows.map(dto);
}

export async function createMilestone(userId: string, projectId: string, input: CreateMilestoneData) {
    const project = await getProjectForMember(userId, projectId, PERM.projectEdit);
    return dto(await prisma.milestone.create({ data: { projectId: project.id, name: input.name, date: input.date! } }));
}

export async function updateMilestone(userId: string, id: string, input: UpdateMilestoneData) {
    const m = await loadMilestone(userId, id, true);
    const completedAt = input.completed === undefined ? undefined : input.completed ? (m.completedAt ?? new Date()) : null;
    return dto(await prisma.milestone.update({ where: { id }, data: { name: input.name, date: input.date ?? undefined, completedAt } }));
}

export async function deleteMilestone(userId: string, id: string) {
    await loadMilestone(userId, id, true);
    await prisma.milestone.delete({ where: { id } });
    return { deleted: id };
}
