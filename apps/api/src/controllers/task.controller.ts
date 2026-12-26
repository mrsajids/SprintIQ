import type { Request, Response } from "express";
import { parse, requireUserId, routeParam } from "../lib/validate.js";
import { createTaskSchema, updateTaskSchema } from "../schemas/task.schemas.js";
import { createTask, getProjectBoard, updateTask } from "../services/task.service.js";

export async function create(req: Request, res: Response) {
    const userId = requireUserId(req);
    const input = parse(createTaskSchema, req.body);

    res.status(201).json(await createTask(userId, routeParam(req), input));
}

export async function getBoard(req: Request, res: Response) {
    const userId = requireUserId(req);

    res.status(200).json(await getProjectBoard(userId, routeParam(req)));
}

export async function update(req: Request, res: Response) {
    const userId = requireUserId(req);
    const input = parse(updateTaskSchema, req.body);

    res.status(200).json(await updateTask(userId, routeParam(req), input));
}
