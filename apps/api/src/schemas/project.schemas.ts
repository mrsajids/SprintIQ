import { z } from "zod";
import { optionalDate, optionalText, requiredString } from "./common.js";

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const PROJECT_KEY = /^[A-Z][A-Z0-9]{1,9}$/;

const color = z.string().regex(HEX_COLOR, "Colour must be a hex value like #6366f1");
const icon = z.string().trim().min(1).max(40);
const key = z
    .string()
    .trim()
    .toUpperCase()
    .regex(PROJECT_KEY, "Key must be 2-10 letters or digits and start with a letter");

export const createProjectSchema = z.object({
    workspaceId: requiredString("Workspace ID is required"),
    name: requiredString("Project name is required"),
    description: optionalText,
    /** Optional; generated from the name when left out. */
    key: key.optional(),
    color: color.optional(),
    icon: icon.optional(),
    method: z.enum(["SCRUM", "KANBAN"]).optional(),
});

export const updateProjectSchema = z
    .object({
        name: requiredString("Project name is required").optional(),
        description: optionalText,
        key: key.optional(),
        color: color.optional(),
        icon: icon.optional(),
        method: z.enum(["SCRUM", "KANBAN"]).optional(),
        health: z.enum(["ON_TRACK", "AT_RISK", "OFF_TRACK", "COMPLETED", "PAUSED"]).optional(),
        leadId: z.string().min(1).nullable().optional(),
        startDate: optionalDate,
        targetDate: optionalDate,
        archived: z.boolean().optional(),
    })
    .refine((v) => Object.values(v).some((x) => x !== undefined), "Nothing to update");

export type CreateProjectData = z.infer<typeof createProjectSchema>;
export type UpdateProjectData = z.infer<typeof updateProjectSchema>;
