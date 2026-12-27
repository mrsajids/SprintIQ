import type { Request, Response } from "express";
import { routeParam } from "../lib/validate.js";
import { getDashboard } from "../services/dashboard.service.js";

// workspaceMemberMiddleware has checked membership.
export async function dashboard(req: Request, res: Response) {
    res.status(200).json(await getDashboard(routeParam(req)));
}
