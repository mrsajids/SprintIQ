import { z } from "zod";

const optionalId = z.string().trim().min(1).nullish();

export const updatePreferencesSchema = z.object({
    theme: z.enum(["LIGHT", "DARK", "SYSTEM"], { error: "Invalid theme" }).optional(),
    issueView: z.enum(["DRAWER", "MODAL", "PAGE", "SPLIT"], { error: "Invalid issue view" }).optional(),
    sidebarCollapsed: z.boolean({ error: "sidebarCollapsed must be true or false" }).optional(),
    lastWorkspaceId: optionalId,
    lastProjectId: optionalId,
});

export type UpdatePreferencesData = z.infer<typeof updatePreferencesSchema>;
