import type { Request, Response } from "express";
import { parse, requireUserId, routeParam } from "../lib/validate.js";
import { createWorkspaceSchema, inviteMemberSchema } from "../schemas/workspace.schemas.js";
import {
    createWorkspace,
    getUserWorkspaces,
    inviteUserToWorkspace,
} from "../services/workspace.service.js";
import { getWorkspaceConfig } from "../services/lookup.service.js";
import { getMyPermissions } from "../services/access.service.js";

export async function create(req: Request, res: Response) {
    const userId = requireUserId(req);
    const { name } = parse(createWorkspaceSchema, req.body);

    res.status(201).json(await createWorkspace(userId, name));
}

export async function list(req: Request, res: Response) {
    const userId = requireUserId(req);

    res.status(200).json(await getUserWorkspaces(userId));
}

// workspaceMemberMiddleware has already checked the workspace and membership.
export async function invite(req: Request, res: Response) {
    const userId = requireUserId(req);
    const { email } = parse(inviteMemberSchema, req.body);
    const member = await inviteUserToWorkspace(userId, routeParam(req), email);

    res.status(200).json({ message: "User invited successfully", member });
}

// workspaceMemberMiddleware has already checked the workspace and membership.
export async function config(req: Request, res: Response) {
    requireUserId(req);
    res.status(200).json(await getWorkspaceConfig(routeParam(req)));
}

/** The caller's permissions in the workspace, plus per-project ones where a project role applies. */
export async function permissions(req: Request, res: Response) {
    res.status(200).json(await getMyPermissions(requireUserId(req), routeParam(req)));
}
