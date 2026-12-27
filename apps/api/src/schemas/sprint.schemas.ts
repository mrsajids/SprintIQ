import { z } from "zod";
import { optionalDate, optionalText } from "./common.js";

export const END_BEFORE_START = "End date cannot be earlier than start date";

const name = z.string({ error: "Sprint name must be text" }).trim().min(1, "Sprint name must not be empty").max(100, "Sprint name is too long");

/**
 * Name and dates are optional: name defaults to "KEY Sprint N", dates follow the
 * previous sprint and the workspace's sprint length. `status` is kept only for the
 * classic web app; ACTIVE runs the same checks as starting the sprint.
 */
export const createSprintSchema = z
    .object({
        name: name.optional(),
        goal: optionalText,
        status: z.enum(["PLANNED", "ACTIVE"], { error: "New sprints are PLANNED or ACTIVE" }).optional(),
        startDate: optionalDate,
        endDate: optionalDate,
    })
    .refine(({ startDate, endDate }) => !(startDate && endDate && endDate < startDate), END_BEFORE_START);

// The date-order check for updates needs the stored dates, so it lives in the service.
// Status changes go through /start and /complete instead.
export const updateSprintSchema = z
    .object({
        name: name.optional(),
        goal: optionalText,
        startDate: optionalDate,
        endDate: optionalDate,
        status: z.never({ error: "Use /start or /complete to change a sprint's status" }).optional(),
    })
    .refine((v) => Object.values(v).some((x) => x !== undefined), "Nothing to update");

export const startSprintSchema = z
    .object({ startDate: optionalDate, endDate: optionalDate, goal: optionalText })
    .refine(({ startDate, endDate }) => !(startDate && endDate && endDate < startDate), END_BEFORE_START);

/** Where unfinished issues go: the backlog, the next planned sprint, or a given planned sprint. */
export const completeSprintSchema = z.object({
    moveTo: z.union([z.literal("backlog"), z.literal("next"), z.string().trim().min(1)], { error: "moveTo is required" }).default("backlog"),
});

export type CreateSprintData = z.infer<typeof createSprintSchema>;
export type UpdateSprintData = z.infer<typeof updateSprintSchema>;
export type StartSprintData = z.infer<typeof startSprintSchema>;
export type CompleteSprintData = z.infer<typeof completeSprintSchema>;
