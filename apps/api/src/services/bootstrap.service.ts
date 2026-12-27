import type { Prisma } from "../generated/prisma/client.js";
import {
    DEFAULT_WORKFLOW_NAME,
    ISSUE_TYPES,
    PERMISSIONS,
    PRIORITIES,
    ROLES,
    STATUSES,
    type SystemRoleKey,
} from "./bootstrap.defaults.js";

type Tx = Prisma.TransactionClient;

/** Makes sure every permission key exists. Safe to call repeatedly. */
export async function ensurePermissions(tx: Tx) {
    await tx.permission.createMany({
        data: PERMISSIONS.map((p, position) => ({ ...p, position })),
        skipDuplicates: true,
    });
}

/**
 * Creates a workspace's default configuration: roles with their permissions,
 * the default workflow and statuses, issue types, priorities and settings.
 * Run inside the transaction that creates the workspace.
 */
export async function bootstrapWorkspace(tx: Tx, workspaceId: string) {
    await ensurePermissions(tx);

    const roleIds = {} as Record<SystemRoleKey, string>;
    for (const [position, role] of ROLES.entries()) {
        const created = await tx.role.create({
            data: {
                workspaceId,
                systemKey: role.systemKey,
                name: role.name,
                description: role.description,
                color: role.color,
                builtIn: true,
                position,
                permissions: { create: role.permissions.map((permissionKey) => ({ permissionKey })) },
            },
            select: { id: true },
        });
        roleIds[role.systemKey] = created.id;
    }

    const workflow = await tx.workflow.create({
        data: {
            workspaceId,
            name: DEFAULT_WORKFLOW_NAME,
            isDefault: true,
            statuses: { create: STATUSES.map((s, position) => ({ ...s, position })) },
        },
        select: { id: true },
    });

    await tx.issueType.createMany({
        data: ISSUE_TYPES.map((t, position) => ({ ...t, position, workspaceId })),
    });

    await tx.priority.createMany({
        data: PRIORITIES.map((p, position) => ({ ...p, position, workspaceId })),
    });

    await tx.workspaceSetting.create({ data: { workspaceId } });

    return { roleIds, workflowId: workflow.id };
}
