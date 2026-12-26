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
    status: z.enum(TaskStatus, { error: "Invalid task status" }).optional(),
    // A blank string unassigns the task, the same as null.
    sprintId: z
        .string({ error: INVALID_SPRINT_ID })
        .trim()
        .transform((value) => value || null)
        .nullish(),
});

export type CreateTaskData = z.infer<typeof createTaskSchema>;
export type UpdateTaskData = z.infer<typeof updateTaskSchema>;
