import { z } from "zod";
import { EMAIL_REGEX, requiredString } from "./common.js";

const INVALID_EMAIL = "Valid email is required";

export const createWorkspaceSchema = z.object({
    name: requiredString("Workspace name is required"),
});

export const inviteMemberSchema = z.object({
    email: z.string({ error: INVALID_EMAIL }).trim().regex(EMAIL_REGEX, INVALID_EMAIL),
});
