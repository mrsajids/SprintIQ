import type { Request, Response } from "express";
import { parse, requireUserId } from "../lib/validate.js";
import { updatePreferencesSchema } from "../schemas/me.schemas.js";
import { getPreferences, updatePreferences } from "../services/me.service.js";

export async function getPrefs(req: Request, res: Response) {
    res.status(200).json(await getPreferences(requireUserId(req)));
}

export async function updatePrefs(req: Request, res: Response) {
    const userId = requireUserId(req);
    const input = parse(updatePreferencesSchema, req.body);
    res.status(200).json(await updatePreferences(userId, input));
}
