import { z } from "zod";

const text = (what: string, max = 40) => z.string({ error: `${what} must be text` }).trim().min(1, `${what} must not be empty`).max(max, `${what} is too long`);
const color = z.string({ error: "Colour is required" }).regex(/^#[0-9a-fA-F]{6}$/, "Colour must be a hex value like #6366f1");
const icon = z.string({ error: "Icon must be text" }).trim().regex(/^[a-z0-9-]{1,40}$/, "Icon must be a lucide icon name like bug");
const id = (what: string) => z.string({ error: `${what} is required` }).trim().min(1, `${what} is required`);
const nothing = (v: object) => Object.values(v).some((x) => x !== undefined);

export const CATEGORIES = ["BACKLOG", "TODO", "IN_PROGRESS", "REVIEW", "DONE", "CANCELED"] as const;
export const LEVELS = ["EPIC", "STANDARD", "SUBTASK"] as const;

const wipLimit = z.number({ error: "WIP limit must be a number" }).int("WIP limit must be a whole number").min(1, "WIP limit must be at least 1").max(999, "WIP limit is too high").nullable();

export const createStatusSchema = z.object({
    name: text("Status name"),
    category: z.enum(CATEGORIES, { error: "Unknown status category" }),
    color,
    wipLimit: wipLimit.optional(),
});
export const updateStatusSchema = z
    .object({
        name: text("Status name").optional(),
        category: z.enum(CATEGORIES, { error: "Unknown status category" }).optional(),
        color: color.optional(),
        wipLimit: wipLimit.optional(),
        // Only true: to stop being the initial status, make another one initial.
        isInitial: z.literal(true, { error: "Make another status the initial one instead" }).optional(),
    })
    .refine(nothing, "Nothing to update");

/** Every id of the list, in the new order. */
export const reorderSchema = z.object({
    ids: z.array(id("Id"), { error: "ids must be a list" }).min(1, "ids must not be empty").refine((ids) => new Set(ids).size === ids.length, "ids must not repeat"),
});

/** Replaces the whole set of allowed moves. An empty list allows any move. */
export const transitionsSchema = z.object({
    transitions: z
        .array(z.object({ from: id("from"), to: id("to") }), { error: "transitions must be a list" })
        .max(400, "Too many transitions")
        .refine((t) => t.every((x) => x.from !== x.to), "A status cannot move to itself"),
});

/** Where the issues of a deleted item go. */
export const deleteWithMoveSchema = z.object({ moveTo: id("moveTo").optional() });
export const deletePrioritySchema = z.object({ moveTo: id("moveTo").nullable().optional() });

export const createIssueTypeSchema = z.object({ name: text("Type name"), icon, color, level: z.enum(LEVELS, { error: "Unknown type level" }) });
export const updateIssueTypeSchema = z
    .object({
        name: text("Type name").optional(),
        icon: icon.optional(),
        color: color.optional(),
        level: z.enum(LEVELS, { error: "Unknown type level" }).optional(),
        isDefault: z.literal(true, { error: "Make another type the default instead" }).optional(),
    })
    .refine(nothing, "Nothing to update");

export const createPrioritySchema = z.object({ name: text("Priority name"), color, icon: icon.nullable().optional() });
export const updatePrioritySchema = z
    .object({ name: text("Priority name").optional(), color: color.optional(), icon: icon.nullable().optional(), isDefault: z.boolean({ error: "isDefault must be true or false" }).optional() })
    .refine(nothing, "Nothing to update");

export const updateLabelSchema = z.object({ name: text("Label name", 40).optional(), color: color.optional() }).refine(nothing, "Nothing to update");

const isTimeZone = (tz: string) => {
    try {
        new Intl.DateTimeFormat("en", { timeZone: tz });
        return true;
    } catch {
        return false;
    }
};
export const updateWorkspaceSettingsSchema = z
    .object({
        name: text("Workspace name", 80).optional(),
        defaultSprintDays: z.number({ error: "Sprint length must be a number" }).int("Sprint length must be whole days").min(1, "Sprint length must be at least 1 day").max(60, "Sprint length can be at most 60 days").optional(),
        weekStartsOn: z.number({ error: "Week start must be a number" }).int().min(0, "Week start is 0 (Sunday) to 6 (Saturday)").max(6, "Week start is 0 (Sunday) to 6 (Saturday)").optional(),
        timezone: z.string({ error: "Timezone must be text" }).trim().refine(isTimeZone, "Unknown timezone").optional(),
    })
    .refine(nothing, "Nothing to update");

export type CreateStatusData = z.infer<typeof createStatusSchema>;
export type UpdateStatusData = z.infer<typeof updateStatusSchema>;
export type TransitionsData = z.infer<typeof transitionsSchema>;
export type CreateIssueTypeData = z.infer<typeof createIssueTypeSchema>;
export type UpdateIssueTypeData = z.infer<typeof updateIssueTypeSchema>;
export type CreatePriorityData = z.infer<typeof createPrioritySchema>;
export type UpdatePriorityData = z.infer<typeof updatePrioritySchema>;
export type UpdateLabelData = z.infer<typeof updateLabelSchema>;
export type UpdateWorkspaceSettingsData = z.infer<typeof updateWorkspaceSettingsSchema>;
