import { z } from "zod";
import { TaskStatus } from "@sprintiq/shared-types";
import { optionalText, requiredString } from "./common.js";

const INVALID_SPRINT_ID = "Invalid sprint ID format";

export const createTaskSchema = z.object({
    title: requiredString("Task title is required and must not be empty"),
    description: optionalText,
});

export const updateTaskSchema = z.object({
    title: requiredString("Title must not be empty").optional(),
    description: optionalText,
    // Legacy status name (TODO, IN_PROGRESS, IN_REVIEW, DONE), used by the current web app.
    status: z.enum(TaskStatus, { error: "Invalid task status" }).optional(),
    // A configurable status of the project's workflow; wins over `status` if both are sent.
    statusId: z.string({ error: "Invalid status ID format" }).trim().min(1, "Invalid status ID format").optional(),
    // A blank string unassigns the task, the same as null.
    sprintId: z
        .string({ error: INVALID_SPRINT_ID })
        .trim()
        .transform((value) => value || null)
        .nullish(),
});

export type CreateTaskData = z.infer<typeof createTaskSchema>;
export type UpdateTaskData = z.infer<typeof updateTaskSchema>;
