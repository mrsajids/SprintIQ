import prisma from "../lib/prisma.js";
import { badRequest, notFound } from "../lib/errors.js";
import type { Prisma, StatusCategory } from "../generated/prisma/client.js";
import type { TaskStatus } from "@sprintiq/shared-types";
import type { SystemRoleKey } from "./bootstrap.defaults.js";

/**
 * Reads of workspace configuration (statuses, issue types, roles).
 * Every lookup goes through here so the Redis cache can be added in one place.
 */

type Db = Prisma.TransactionClient | typeof prisma;

// ── Legacy status names ──────────────────────────────────────────────────────
// The current web app still speaks TODO / IN_PROGRESS / IN_REVIEW / DONE.
// Until the UI uses statusId, the API translates through the status category.

export const LEGACY_TO_CATEGORY: Record<TaskStatus, StatusCategory> = {
    TODO: "TODO",
    IN_PROGRESS: "IN_PROGRESS",
    IN_REVIEW: "REVIEW",
    DONE: "DONE",
};

export const CATEGORY_TO_LEGACY: Record<StatusCategory, TaskStatus> = {
    BACKLOG: "TODO",
    TODO: "TODO",
    IN_PROGRESS: "IN_PROGRESS",
    REVIEW: "IN_REVIEW",
    DONE: "DONE",
    CANCELED: "DONE",
};

// ── Lookups ──────────────────────────────────────────────────────────────────

export async function getWorkflowStatuses(workflowId: string, db: Db = prisma) {
    return db.workflowStatus.findMany({
        where: { workflowId },
        orderBy: { position: "asc" },
    });
}

/** The status new issues start in: the one marked initial, else the first. */
export async function getInitialStatus(workflowId: string, db: Db = prisma) {
    const statuses = await getWorkflowStatuses(workflowId, db);
    const status = statuses.find((s) => s.isInitial) ?? statuses[0];
    if (!status) throw notFound("The project's workflow has no statuses");
    return status;
}

/** The first status (by position) in the workflow with this category. */
export async function getStatusForCategory(workflowId: string, category: StatusCategory, db: Db = prisma) {
    const statuses = await getWorkflowStatuses(workflowId, db);
    const status = statuses.find((s) => s.category === category);
    if (!status) throw notFound(`The project's workflow has no ${category} status`);
    return status;
}

/** Refuses a status change the workflow's allowed moves do not include. No rules from a status allow any move. */
export async function assertTransition(db: Db, fromStatusId: string, to: { id: string; name?: string }) {
    const allowed = await db.workflowTransition.findMany({ where: { fromStatusId }, select: { toStatusId: true } });
    if (allowed.length && !allowed.some((t) => t.toStatusId === to.id)) {
        const names = await db.workflowStatus.findMany({ where: { id: { in: [fromStatusId, to.id] } }, select: { id: true, name: true } });
        const name = (id: string) => names.find((n) => n.id === id)?.name ?? "that status";
        throw badRequest(`The workflow does not allow moving from ${name(fromStatusId)} to ${to.name ?? name(to.id)}`);
    }
}

export async function getDefaultWorkflowId(workspaceId: string, db: Db = prisma) {
    const workflow = await db.workflow.findFirst({
        where: { workspaceId },
        orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
        select: { id: true },
    });
    if (!workflow) throw notFound("Workspace has no workflow");
    return workflow.id;
}

export async function getDefaultIssueTypeId(workspaceId: string, db: Db = prisma) {
    const type = await db.issueType.findFirst({
        where: { workspaceId, level: "STANDARD" },
        orderBy: [{ isDefault: "desc" }, { position: "asc" }],
        select: { id: true },
    });
    if (!type) throw notFound("Workspace has no issue types");
    return type.id;
}

export async function getSystemRoleId(workspaceId: string, systemKey: SystemRoleKey, db: Db = prisma) {
    const role = await db.role.findUnique({
        where: { workspaceId_systemKey: { workspaceId, systemKey } },
        select: { id: true },
    });
    if (!role) throw notFound(`Workspace has no ${systemKey} role`);
    return role.id;
}

/**
 * Everything the UI needs to render a workspace, in one call:
 * workflows with statuses, issue types, priorities, labels, roles and members.
 */
export async function getWorkspaceConfig(workspaceId: string) {
    const [workspace, workflows, issueTypes, priorities, labels, roles, members] = await Promise.all([
        prisma.workspace.findUnique({
            where: { id: workspaceId },
            select: { id: true, name: true, slug: true, settings: true },
        }),
        prisma.workflow.findMany({
            where: { workspaceId },
            orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
            select: { id: true, name: true, isDefault: true, statuses: { orderBy: { position: "asc" } } },
        }),
        prisma.issueType.findMany({ where: { workspaceId }, orderBy: { position: "asc" } }),
        prisma.priority.findMany({ where: { workspaceId }, orderBy: { position: "asc" } }),
        prisma.label.findMany({ where: { workspaceId }, orderBy: { name: "asc" } }),
        prisma.role.findMany({
            where: { workspaceId },
            orderBy: { position: "asc" },
            include: { permissions: { select: { permissionKey: true } } },
        }),
        prisma.workspaceMember.findMany({
            where: { workspaceId },
            orderBy: { createdAt: "asc" },
            select: {
                roleId: true,
                capacity: true,
                user: { select: { id: true, name: true, email: true, title: true, avatarColor: true } },
            },
        }),
    ]);
    if (!workspace) throw notFound("Workspace not found");

    return {
        workspace,
        workflows,
        issueTypes,
        priorities,
        labels,
        roles: roles.map(({ permissions, ...role }) => ({
            ...role,
            permissions: permissions.map((p) => p.permissionKey),
        })),
        members: members.map(({ user, ...m }) => ({ ...user, ...m })),
    };
}
