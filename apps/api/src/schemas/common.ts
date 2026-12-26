import { z } from "zod";

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** A string that must be non-empty after trimming; one message for missing, wrong type or blank. */
export const requiredString = (message: string) =>
    z.string({ error: message }).trim().min(1, message);

/**
 * Optional free text: strings are trimmed and blank becomes null; null stays null;
 * any other type becomes null; undefined stays undefined (meaning "leave unchanged").
 */
export const optionalText = z
    .string()
    .trim()
    .transform((value) => value || null)
    .nullish()
    .catch(null);

const INVALID_DATE = "Invalid date format";

/** undefined = not provided, null = clear, otherwise anything `new Date()` accepts. */
export const optionalDate = z
    .union([z.string(), z.number(), z.null()], { error: INVALID_DATE })
    .optional()
    .transform((value, ctx) => {
        if (value === undefined || value === null) return value;
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) {
            ctx.addIssue({ code: "custom", message: INVALID_DATE });
            return z.NEVER;
        }
        return date;
    });
