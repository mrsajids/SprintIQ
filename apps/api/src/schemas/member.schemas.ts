import { z } from "zod";
import { EMAIL_REGEX } from "./common.js";

const INVALID_EMAIL = "Valid email is required";

export const updateMemberSchema = z
    .object({
        roleId: z.string().min(1).optional(),
        capacity: z.number().int().min(0, "Capacity can't be negative").max(200, "Capacity is at most 200").optional(),
    })
    .refine((v) => v.roleId !== undefined || v.capacity !== undefined, { message: "Nothing to update" });

export const createInvitationSchema = z.object({
    email: z.string({ error: INVALID_EMAIL }).trim().regex(EMAIL_REGEX, INVALID_EMAIL),
    roleId: z.string().min(1).optional(),
});
