import { z } from "zod";
import { optionalText, requiredString } from "./common.js";

const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Colour must be a hex value like #6366f1");
const name = requiredString("Role name is required").pipe(z.string().max(40, "Role name is at most 40 characters"));
const permissions = z.array(z.string().min(1)).max(100);

export const createRoleSchema = z.object({
    name,
    description: optionalText,
    color: color.optional(),
    permissions: permissions.default([]),
});

export const updateRoleSchema = z
    .object({ name: name.optional(), description: optionalText, color: color.optional(), permissions: permissions.optional() })
    .refine((v) => Object.values(v).some((x) => x !== undefined), { message: "Nothing to update" });

export const deleteRoleSchema = z.object({ reassignTo: z.string().min(1).optional() });

export const addProjectMemberSchema = z.object({ userId: z.string().min(1), roleId: z.string().min(1).nullable().optional() });
export const updateProjectMemberSchema = z.object({ roleId: z.string().min(1).nullable() });
