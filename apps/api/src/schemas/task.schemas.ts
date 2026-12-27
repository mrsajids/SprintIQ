import { z } from "zod";
import { TaskStatus } from "@sprintiq/shared-types";
import { optionalDate, optionalText, requiredString } from "./common.js";

const INVALID_SPRINT_ID = "Invalid sprint ID format";

/** An optional id: blank string or null clears it, undefined leaves it unchanged. */
const optionalId = (message: string) =>
    z
        .string({ error: message })
        .trim()
        .transform((value) => value || null)
        .nullish();

const id = (message: string) => z.string({ error: message }).trim().min(1, message);
const estimate = z.number({ error: "Estimate must be a number" }).min(0, "Estimate must not be negative").max(1000).nullish();
const labelIds = z.array(id("Invalid label ID"), { error: "labelIds must be a list" }).max(20, "At most 20 labels");

export const createTaskSchema = z.object({
    title: requiredString("Task title is required and must not be empty"),
    description: optionalText,
    // Everything below is optional; defaults: type = workspace default, status = workflow's
    // initial status, priority = workspace default.
    typeId: id("Invalid type ID").optional(),
    statusId: id("Invalid status ID").optional(),
    priorityId: optionalId("Invalid priority ID"),
    assigneeId: optionalId("Invalid assignee ID"),
    sprintId: optionalId(INVALID_SPRINT_ID),
    parentId: optionalId("Invalid parent ID"),
    epicId: optionalId("Invalid epic ID"),
    estimate,
    startDate: optionalDate,
    dueDate: optionalDate,
    labelIds: labelIds.optional(),
});

export const updateTaskSchema = z.object({
    title: requiredString("Title must not be empty").optional(),
    description: optionalText,
    // Legacy status name (TODO, IN_PROGRESS, IN_REVIEW, DONE), used by the current web app.
    status: z.enum(TaskStatus, { error: "Invalid task status" }).optional(),
    // A configurable status of the project's workflow; wins over `status` if both are sent.
    statusId: z.string({ error: "Invalid status ID format" }).trim().min(1, "Invalid status ID format").optional(),
    // A blank string unassigns the task, the same as null.
    sprintId: optionalId(INVALID_SPRINT_ID),
    typeId: id("Invalid type ID").optional(),
    priorityId: optionalId("Invalid priority ID"),
    assigneeId: optionalId("Invalid assignee ID"),
    parentId: optionalId("Invalid parent ID"),
    epicId: optionalId("Invalid epic ID"),
    estimate,
    startDate: optionalDate,
    dueDate: optionalDate,
    /** Replaces the issue's labels with exactly this set. */
    labelIds: labelIds.optional(),
});

/** Comma-separated ids in a query string, e.g. `?statusId=a,b`. */
const idList = z
    .string()
    .transform((s) => s.split(",").map((x) => x.trim()).filter(Boolean))
    .optional();

export const listIssuesSchema = z.object({
    projectId: idList,
    typeId: idList,
    statusId: idList,
    statusCategory: z
        .string()
        .transform((s) => s.split(",").map((x) => x.trim().toUpperCase()).filter(Boolean))
        .pipe(z.array(z.enum(["BACKLOG", "TODO", "IN_PROGRESS", "REVIEW", "DONE", "CANCELED"], { error: "Unknown status category" })))
        .optional(),
    /** `none` matches issues without a priority. */
    priorityId: idList,
    /** `me` is the caller; `none` matches unassigned issues. */
    assigneeId: idList,
    labelId: idList,
    /** `none` matches issues outside any sprint (the backlog). */
    sprintId: z.string().trim().min(1).optional(),
    parentId: z.string().trim().min(1).optional(),
    epicId: z.string().trim().min(1).optional(),
    /** `false` hides subtasks (the issues page lists them under their parent). */
    subtasks: z.enum(["true", "false"]).optional(),
    /** Text in the title, or an issue key such as ATL-12. */
    q: z.string().trim().max(200).optional(),
    cursor: z.string().trim().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(200).default(50),
});

export const commentSchema = z.object({
    body: requiredString("Comment must not be empty").pipe(z.string().max(10_000, "Comment is too long")),
});

export const createLabelSchema = z.object({
    name: requiredString("Label name is required").pipe(z.string().max(40, "Label name is too long")),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Colour must be a hex value like #6366f1"),
});

export type CreateTaskData = z.infer<typeof createTaskSchema>;
export type UpdateTaskData = z.infer<typeof updateTaskSchema>;
export type ListIssuesQuery = z.infer<typeof listIssuesSchema>;

/**
 * PATCH /tasks/:id/move. `beforeId` / `afterId` are the issues that should end up
 * directly above / below the moved one (either may be null at a list end; omit both
 * to keep the current position).
 */
export const moveTaskSchema = z
    .object({
        statusId: id("Invalid status ID").optional(),
        sprintId: optionalId(INVALID_SPRINT_ID),
        beforeId: id("Invalid beforeId").nullish(),
        afterId: id("Invalid afterId").nullish(),
    })
    .refine((v) => Object.values(v).some((x) => x !== undefined), "Nothing to move");

export type MoveTaskData = z.infer<typeof moveTaskSchema>;
