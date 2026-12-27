import type { Request, Response } from "express";
import { parse, requireUserId, routeParam } from "../lib/validate.js";
import { commentSchema, createLabelSchema, createTaskSchema, listIssuesSchema, moveTaskSchema, updateTaskSchema } from "../schemas/task.schemas.js";
import { moveTask } from "../services/move.service.js";
import {
    createTask,
    deleteTask,
    getProjectBoard,
    getTask,
    getTaskByKey,
    listIssues,
    updateTask,
} from "../services/task.service.js";
import {
    addComment,
    createLabel,
    deleteComment,
    deleteLabel,
    editComment,
    getTaskActivity,
    listComments,
    listLabels,
} from "../services/comment.service.js";

/* --------------------------------- Issues --------------------------------- */

export async function create(req: Request, res: Response) {
    const userId = requireUserId(req);
    const input = parse(createTaskSchema, req.body);

    res.status(201).json(await createTask(userId, routeParam(req), input));
}

export async function getBoard(req: Request, res: Response) {
    const userId = requireUserId(req);

    res.status(200).json(await getProjectBoard(userId, routeParam(req)));
}

export async function getOne(req: Request, res: Response) {
    const userId = requireUserId(req);

    res.status(200).json(await getTask(userId, routeParam(req)));
}

export async function update(req: Request, res: Response) {
    const userId = requireUserId(req);
    const input = parse(updateTaskSchema, req.body);

    res.status(200).json(await updateTask(userId, routeParam(req), input));
}

export async function move(req: Request, res: Response) {
    const userId = requireUserId(req);
    const input = parse(moveTaskSchema, req.body);

    res.status(200).json(await moveTask(userId, routeParam(req), input));
}

export async function remove(req: Request, res: Response) {
    const userId = requireUserId(req);
    await deleteTask(userId, routeParam(req));

    res.status(204).end();
}

// The two below run after workspaceMemberMiddleware (`:id` is the workspace).
export async function listByWorkspace(req: Request, res: Response) {
    const userId = requireUserId(req);
    const query = parse(listIssuesSchema, req.query);

    res.status(200).json(await listIssues(userId, routeParam(req), query));
}

export async function getByKey(req: Request, res: Response) {
    requireUserId(req);

    res.status(200).json(await getTaskByKey(routeParam(req), routeParam(req, "key")));
}

/* ---------------------------- Comments & activity --------------------------- */

export async function comments(req: Request, res: Response) {
    const userId = requireUserId(req);

    res.status(200).json(await listComments(userId, routeParam(req)));
}

export async function comment(req: Request, res: Response) {
    const userId = requireUserId(req);
    const { body } = parse(commentSchema, req.body);

    res.status(201).json(await addComment(userId, routeParam(req), body));
}

export async function updateComment(req: Request, res: Response) {
    const userId = requireUserId(req);
    const { body } = parse(commentSchema, req.body);

    res.status(200).json(await editComment(userId, routeParam(req), body));
}

export async function removeComment(req: Request, res: Response) {
    const userId = requireUserId(req);
    await deleteComment(userId, routeParam(req));

    res.status(204).end();
}

export async function activity(req: Request, res: Response) {
    const userId = requireUserId(req);

    res.status(200).json(await getTaskActivity(userId, routeParam(req)));
}

/* --------------------------------- Labels --------------------------------- */

export async function labels(req: Request, res: Response) {
    requireUserId(req);

    res.status(200).json(await listLabels(routeParam(req)));
}

export async function addLabel(req: Request, res: Response) {
    requireUserId(req);
    const { name, color } = parse(createLabelSchema, req.body);

    res.status(201).json(await createLabel(routeParam(req), name, color));
}

export async function removeLabel(req: Request, res: Response) {
    const userId = requireUserId(req);
    await deleteLabel(userId, routeParam(req));

    res.status(204).end();
}
