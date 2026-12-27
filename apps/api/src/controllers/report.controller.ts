import type { Request, Response } from "express";
import { requireUserId, routeParam } from "../lib/validate.js";
import { getBreakdown, getBurndown, getVelocity } from "../services/report.service.js";

export async function burndown(req: Request, res: Response) {
    const sprintId = typeof req.query.sprintId === "string" && req.query.sprintId ? req.query.sprintId : undefined;
    res.status(200).json(await getBurndown(requireUserId(req), routeParam(req), sprintId));
}

export async function velocity(req: Request, res: Response) {
    res.status(200).json(await getVelocity(requireUserId(req), routeParam(req)));
}

export async function breakdown(req: Request, res: Response) {
    res.status(200).json(await getBreakdown(requireUserId(req), routeParam(req)));
}
