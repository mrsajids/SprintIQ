import type { Request, Response } from "express";
import { parse, requireUserId, routeParam } from "../lib/validate.js";
import { addDependencySchema, createMilestoneSchema, updateMilestoneSchema } from "../schemas/timeline.schemas.js";
import { createMilestone, deleteMilestone, listMilestones, updateMilestone } from "../services/milestone.service.js";
import { addDependency, listDependencies, removeDependency } from "../services/dependency.service.js";
import { getTimeline } from "../services/timeline.service.js";

export async function timeline(req: Request, res: Response) {
    res.status(200).json(await getTimeline(requireUserId(req), routeParam(req)));
}

export async function milestones(req: Request, res: Response) {
    res.status(200).json(await listMilestones(requireUserId(req), routeParam(req)));
}

export async function addMilestone(req: Request, res: Response) {
    const input = parse(createMilestoneSchema, req.body);
    res.status(201).json(await createMilestone(requireUserId(req), routeParam(req), input));
}

export async function patchMilestone(req: Request, res: Response) {
    const input = parse(updateMilestoneSchema, req.body);
    res.status(200).json(await updateMilestone(requireUserId(req), routeParam(req), input));
}

export async function removeMilestone(req: Request, res: Response) {
    res.status(200).json(await deleteMilestone(requireUserId(req), routeParam(req)));
}

export async function dependencies(req: Request, res: Response) {
    res.status(200).json(await listDependencies(requireUserId(req), routeParam(req)));
}

export async function addDependencyController(req: Request, res: Response) {
    const input = parse(addDependencySchema, req.body);
    res.status(201).json(await addDependency(requireUserId(req), routeParam(req), input));
}

export async function removeDependencyController(req: Request, res: Response) {
    res.status(200).json(await removeDependency(requireUserId(req), routeParam(req), routeParam(req, "dependencyId")));
}
