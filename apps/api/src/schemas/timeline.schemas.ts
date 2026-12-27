import { z } from "zod";
import { optionalDate } from "./common.js";

const name = z.string({ error: "Milestone name must be text" }).trim().min(1, "Milestone name must not be empty").max(100, "Milestone name is too long");
const date = optionalDate.refine((d) => d !== null, "Milestone date is required");

export const createMilestoneSchema = z.object({
    name,
    date: date.refine((d) => d !== undefined, "Milestone date is required"),
});

export const updateMilestoneSchema = z
    .object({ name: name.optional(), date, completed: z.boolean({ error: "completed must be true or false" }).optional() })
    .refine((v) => Object.values(v).some((x) => x !== undefined), "Nothing to update");

/** Exactly one side: this issue is blocked by `blockedBy`, or it blocks `blocks`. */
export const addDependencySchema = z
    .object({ blockedBy: z.string().trim().min(1).optional(), blocks: z.string().trim().min(1).optional() })
    .refine((v) => !!v.blockedBy !== !!v.blocks, "Give either blockedBy or blocks");

export type CreateMilestoneData = z.infer<typeof createMilestoneSchema>;
export type UpdateMilestoneData = z.infer<typeof updateMilestoneSchema>;
export type AddDependencyData = z.infer<typeof addDependencySchema>;
