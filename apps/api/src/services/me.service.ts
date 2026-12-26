import prisma from "../lib/prisma.js";
import type { UpdatePreferencesData } from "../schemas/me.schemas.js";

const select = {
    theme: true,
    issueView: true,
    sidebarCollapsed: true,
    lastWorkspaceId: true,
    lastProjectId: true,
} as const;

/** The user's preferences; defaults until they change something (no row yet). */
export async function getPreferences(userId: string) {
    const prefs = await prisma.userPreference.findUnique({ where: { userId }, select });
    return prefs ?? { theme: "SYSTEM", issueView: "DRAWER", sidebarCollapsed: false, lastWorkspaceId: null, lastProjectId: null };
}

export async function updatePreferences(userId: string, input: UpdatePreferencesData) {
    return prisma.userPreference.upsert({
        where: { userId },
        create: { userId, ...input },
        update: input,
        select,
    });
}
