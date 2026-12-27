import prisma from "../lib/prisma.js";
import { firstFree, slugify } from "../lib/naming.js";
import { bootstrapWorkspace } from "./bootstrap.service.js";

/**
 * The old two-value role the current web app expects. Owner and Admin map to
 * ADMIN; every other role, custom roles included, maps to MEMBER.
 */
const legacyRole = (systemKey: string | null) =>
    systemKey === "owner" || systemKey === "admin" ? "ADMIN" : "MEMBER";

async function uniqueSlug(name: string) {
    const base = slugify(name);
    const taken = await prisma.workspace.findMany({
        where: { slug: { startsWith: base } },
        select: { slug: true },
    });
    return firstFree(base, taken.map((w) => w.slug ?? ""), "-");
}

export async function createWorkspace(userId: string, name: string) {
    const trimmedName = name.trim();
    const slug = await uniqueSlug(trimmedName);

    return prisma.$transaction(async (tx) => {
        const workspace = await tx.workspace.create({
            data: { name: trimmedName, slug },
        });

        const { roleIds } = await bootstrapWorkspace(tx, workspace.id);

        await tx.workspaceMember.create({
            data: {
                workspaceId: workspace.id,
                userId,
                roleId: roleIds.owner,
            },
        });

        return workspace;
    });
}

export async function getUserWorkspaces(userId: string) {
    const memberships = await prisma.workspaceMember.findMany({
        where: { userId },
        include: {
            workspace: true,
            role: { select: { id: true, name: true, systemKey: true } },
        },
        orderBy: { createdAt: "desc" },
    });

    return memberships.map((membership) => ({
        id: membership.workspace.id,
        name: membership.workspace.name,
        slug: membership.workspace.slug,
        role: legacyRole(membership.role.systemKey),
        roleId: membership.role.id,
        roleName: membership.role.name,
    }));
}
