import type { NextFunction, Request, Response } from "express";
import prisma from "../lib/prisma.js";
import { badRequest, notFound } from "../lib/errors.js";
import { requireUserId } from "../lib/validate.js";
import { assertWorkspaceMember, requirePermission, type PermissionKey } from "../services/access.service.js";
import type { Workspace, WorkspaceMember } from "../generated/prisma/client.js";

declare global {
    namespace Express {
        interface Request {
            workspace?: Workspace;
            workspaceMember?: WorkspaceMember;
        }
    }
}

/** Requires the user to belong to the workspace named by `:id` or `body.workspaceId`. */
export async function workspaceMemberMiddleware(req: Request, _res: Response, next: NextFunction) {
    const userId = requireUserId(req);
    const workspaceId: unknown = req.params.id ?? req.body?.workspaceId;

    if (typeof workspaceId !== "string" || !workspaceId.trim()) {
        throw badRequest("Workspace ID is required");
    }

    const workspace = await prisma.workspace.findUnique({ where: { id: workspaceId } });

    if (!workspace) {
        throw notFound("Workspace not found");
    }

    req.workspace = workspace;
    req.workspaceMember = await assertWorkspaceMember(userId, workspaceId);
    next();
}

/** Use after workspaceMemberMiddleware: requires a workspace-level permission. */
export function requireWorkspacePermission(key: PermissionKey) {
    return async (req: Request, _res: Response, next: NextFunction) => {
        await requirePermission(requireUserId(req), req.workspace!.id, key);
        next();
    };
}
