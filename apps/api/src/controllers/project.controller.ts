import type { Request, Response } from "express";
import { parse, requireUserId, routeParam } from "../lib/validate.js";
import { createProjectSchema, updateProjectSchema } from "../schemas/project.schemas.js";
import {
    createProject,
    getProject,
    getWorkspaceProjects,
    setFavorite,
    updateProject,
} from "../services/project.service.js";

// create and listByWorkspace run after workspaceMemberMiddleware; the others
// check membership in the service through the project's workspace.
export async function create(req: Request, res: Response) {
    const userId = requireUserId(req);
    const input = parse(createProjectSchema, req.body);

    res.status(201).json(await createProject(userId, input));
}

export async function listByWorkspace(req: Request, res: Response) {
    const userId = requireUserId(req);
    const includeArchived = req.query.archived === "true";

    res.status(200).json(await getWorkspaceProjects(userId, routeParam(req), includeArchived));
}

export async function getOne(req: Request, res: Response) {
    const userId = requireUserId(req);

    res.status(200).json(await getProject(userId, routeParam(req)));
}

export async function update(req: Request, res: Response) {
    const userId = requireUserId(req);
    const input = parse(updateProjectSchema, req.body);

    res.status(200).json(await updateProject(userId, routeParam(req), input));
}

export async function favorite(req: Request, res: Response) {
    const userId = requireUserId(req);

    res.status(200).json(await setFavorite(userId, routeParam(req), true));
}

export async function unfavorite(req: Request, res: Response) {
    const userId = requireUserId(req);

    res.status(200).json(await setFavorite(userId, routeParam(req), false));
}
