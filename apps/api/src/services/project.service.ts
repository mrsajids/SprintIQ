import prisma from "../lib/prisma.js";
import { badRequest, conflict } from "../lib/errors.js";
import { Prisma } from "../generated/prisma/client.js";
import { firstFree, projectKeyBase } from "../lib/naming.js";
import type { CreateProjectData, UpdateProjectData } from "../schemas/project.schemas.js";
import { PERM, getProjectForMember } from "./access.service.js";
import { getDefaultWorkflowId } from "./lookup.service.js";

async function uniqueProjectKey(workspaceId: string, name: string) {
    const base = projectKeyBase(name);
    const taken = await prisma.project.findMany({
        where: { workspaceId, key: { startsWith: base } },
        select: { key: true },
    });
    return firstFree(base, taken.map((p) => p.key));
}

/** A duplicate key (unique index) surfaces as a readable 409. */
function rethrowKeyConflict(error: unknown, message: string): never {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw conflict(message);
    }
    throw error;
}

export async function createProject(userId: string, input: CreateProjectData) {
    const workflowId = await getDefaultWorkflowId(input.workspaceId);
    const key = input.key ?? (await uniqueProjectKey(input.workspaceId, input.name));

    try {
        return await prisma.$transaction(async (tx) => {
            const project = await tx.project.create({
                data: {
                    workspaceId: input.workspaceId,
                    name: input.name,
                    description: input.description ?? null,
                    key,
                    color: input.color,
                    icon: input.icon,
                    method: input.method,
                    workflowId,
                    createdById: userId,
                    leadId: userId,
                },
            });

            // Same access as before: every workspace member can open the project.
            const members = await tx.workspaceMember.findMany({
                where: { workspaceId: input.workspaceId },
                select: { userId: true },
            });
            await tx.projectMember.createMany({
                data: members.map((m) => ({ projectId: project.id, userId: m.userId })),
                skipDuplicates: true,
            });

            return project;
        });
    } catch (error) {
        rethrowKeyConflict(
            error,
            input.key ? `Key ${key} is already used in this workspace` : "A project with this key was just created; please try again",
        );
    }
}

const projectInclude = {
    lead: { select: { id: true, name: true } },
    _count: { select: { tasks: true, members: true } },
} satisfies Prisma.ProjectInclude;

type ProjectRow = Prisma.ProjectGetPayload<{ include: typeof projectInclude }>;

/** API shape: the project plus lead, favourite flag and issue counts. */
function toProjectDto({ _count, ...project }: ProjectRow, favorite: boolean, doneCount: number) {
    return {
        ...project,
        isFavorite: favorite,
        issueCount: _count.tasks,
        doneCount,
        memberCount: _count.members,
    };
}

/** Issues per project whose status is finished (done or canceled). */
async function doneCounts(where: Prisma.TaskWhereInput) {
    const rows = await prisma.task.groupBy({
        by: ["projectId"],
        where: { ...where, status: { category: { in: ["DONE", "CANCELED"] } } },
        _count: { _all: true },
    });
    return new Map(rows.map((r) => [r.projectId, r._count._all]));
}

export async function getWorkspaceProjects(userId: string, workspaceId: string, includeArchived = false) {
    const [projects, favorites, done] = await Promise.all([
        prisma.project.findMany({
            where: { workspaceId, ...(includeArchived ? {} : { archivedAt: null }) },
            include: projectInclude,
            orderBy: { createdAt: "desc" },
        }),
        prisma.projectFavorite.findMany({ where: { userId, project: { workspaceId } }, select: { projectId: true } }),
        doneCounts({ project: { workspaceId } }),
    ]);
    const favSet = new Set(favorites.map((f) => f.projectId));
    return projects.map((p) => toProjectDto(p, favSet.has(p.id), done.get(p.id) ?? 0));
}

export async function getProject(userId: string, projectId: string) {
    await getProjectForMember(userId, projectId);
    const [project, favorite, done] = await Promise.all([
        prisma.project.findUniqueOrThrow({ where: { id: projectId }, include: projectInclude }),
        prisma.projectFavorite.findUnique({ where: { userId_projectId: { userId, projectId } } }),
        doneCounts({ projectId }),
    ]);
    return toProjectDto(project, !!favorite, done.get(projectId) ?? 0);
}

export async function updateProject(userId: string, projectId: string, input: UpdateProjectData) {
    const { archived, leadId, ...fields } = input;
    // Archiving needs project.delete; every other field needs project.edit.
    const { workspaceId } = await getProjectForMember(userId, projectId, archived !== undefined ? PERM.projectDelete : PERM.projectEdit);
    if (archived !== undefined && Object.values({ leadId, ...fields }).some((v) => v !== undefined)) {
        await getProjectForMember(userId, projectId, PERM.projectEdit);
    }

    if (leadId) {
        const member = await prisma.workspaceMember.findUnique({
            where: { userId_workspaceId: { userId: leadId, workspaceId } },
        });
        if (!member) throw badRequest("The lead must be a member of this workspace");
    }

    try {
        await prisma.project.update({
            where: { id: projectId },
            data: {
                ...fields,
                ...(leadId !== undefined && { leadId }),
                ...(archived !== undefined && { archivedAt: archived ? new Date() : null }),
            },
        });
    } catch (error) {
        rethrowKeyConflict(error, `Key ${input.key} is already used in this workspace`);
    }
    return getProject(userId, projectId);
}

export async function setFavorite(userId: string, projectId: string, favorite: boolean) {
    await getProjectForMember(userId, projectId);
    if (favorite) {
        await prisma.projectFavorite.upsert({
            where: { userId_projectId: { userId, projectId } },
            create: { userId, projectId },
            update: {},
        });
    } else {
        await prisma.projectFavorite.deleteMany({ where: { userId, projectId } });
    }
    return { projectId, isFavorite: favorite };
}
