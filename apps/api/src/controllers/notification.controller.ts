import type { Request, Response } from "express";
import { z } from "zod";
import { parse, requireUserId, routeParam } from "../lib/validate.js";
import { listNotifications, markAllRead, markRead, unreadCount } from "../services/notification.service.js";

const listSchema = z.object({
    unread: z.enum(["true", "false"]).optional().transform((v) => v === "true"),
    cursor: z.string().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
});

// Workspace routes: workspaceMemberMiddleware has checked membership.
export async function list(req: Request, res: Response) {
    const query = parse(listSchema, req.query);
    res.status(200).json(await listNotifications(requireUserId(req), routeParam(req), query));
}

export async function count(req: Request, res: Response) {
    res.status(200).json(await unreadCount(requireUserId(req), routeParam(req)));
}

export async function readAll(req: Request, res: Response) {
    res.status(200).json(await markAllRead(requireUserId(req), routeParam(req)));
}

export async function read(req: Request, res: Response) {
    res.status(200).json(await markRead(requireUserId(req), routeParam(req)));
}
