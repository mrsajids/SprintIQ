import type { Request, Response } from "express";
import { parse, requireUserId, routeParam } from "../lib/validate.js";
import { completeSprintSchema, createSprintSchema, startSprintSchema, updateSprintSchema } from "../schemas/sprint.schemas.js";
import { completeSprint, createSprint, deleteSprint, getProjectSprints, startSprint, updateSprint } from "../services/sprint.service.js";

export async function create(req: Request, res: Response) {
    const userId = requireUserId(req);
    const input = parse(createSprintSchema, req.body);

    res.status(201).json(await createSprint(userId, routeParam(req), input));
}

export async function listByProject(req: Request, res: Response) {
    const userId = requireUserId(req);

    res.status(200).json(await getProjectSprints(userId, routeParam(req)));
}

export async function update(req: Request, res: Response) {
    const userId = requireUserId(req);
    const input = parse(updateSprintSchema, req.body);

    res.status(200).json(await updateSprint(userId, routeParam(req), input));
}

export async function remove(req: Request, res: Response) {
    const userId = requireUserId(req);

    res.status(200).json(await deleteSprint(userId, routeParam(req)));
}

export async function start(req: Request, res: Response) {
    const userId = requireUserId(req);
    const input = parse(startSprintSchema, req.body);

    res.status(200).json(await startSprint(userId, routeParam(req), input));
}

export async function complete(req: Request, res: Response) {
    const userId = requireUserId(req);
    const input = parse(completeSprintSchema, req.body);

    res.status(200).json(await completeSprint(userId, routeParam(req), input));
}
