import { z } from "zod";
import { SprintStatus } from "@sprintiq/shared-types";
import { optionalDate, optionalText, requiredString } from "./common.js";

export const END_BEFORE_START = "End date cannot be earlier than start date";

const sprintStatus = z.enum(SprintStatus, { error: "Invalid sprint status" }).optional();

export const createSprintSchema = z
    .object({
        name: requiredString("Sprint name is required and must not be empty"),
        goal: optionalText,
        status: sprintStatus,
        startDate: optionalDate,
        endDate: optionalDate,
    })
    .refine(
        ({ startDate, endDate }) => !(startDate && endDate && endDate < startDate),
        END_BEFORE_START
    );

// The date-order check for updates needs the stored dates, so it lives in the service.
export const updateSprintSchema = z.object({
    name: requiredString("Sprint name must not be empty").optional(),
    goal: optionalText,
    status: sprintStatus,
    startDate: optionalDate,
    endDate: optionalDate,
});

export type CreateSprintData = z.infer<typeof createSprintSchema>;
export type UpdateSprintData = z.infer<typeof updateSprintSchema>;
