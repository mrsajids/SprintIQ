import type { Request, Response } from "express";
import { parse, requireUserId, routeParam } from "../lib/validate.js";
import { createProjectSchema } from "../schemas/project.schemas.js";
import { createProject, getWorkspaceProjects } from "../services/project.service.js";

// Both handlers run after workspaceMemberMiddleware, which checks membership.
export async function create(req: Request, res: Response) {
    const userId = requireUserId(req);
    const input = parse(createProjectSchema, req.body);

    res.status(201).json(await createProject(userId, input));
}

export async function listByWorkspace(req: Request, res: Response) {
    requireUserId(req);

    res.status(200).json(await getWorkspaceProjects(routeParam(req)));
}
