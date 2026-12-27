import type { Request, Response } from "express";
import { parse, requireUserId, routeParam } from "../lib/validate.js";
import {
    createIssueTypeSchema, createPrioritySchema, createStatusSchema, deletePrioritySchema, deleteWithMoveSchema, reorderSchema, transitionsSchema,
    updateIssueTypeSchema, updateLabelSchema, updatePrioritySchema, updateStatusSchema, updateWorkspaceSettingsSchema,
} from "../schemas/config.schemas.js";
import * as config from "../services/config.service.js";

const user = requireUserId;
const id = (req: Request) => routeParam(req);
// DELETE takes moveTo in the body or the query string.
const body = (req: Request) => ({ ...(req.query as object), ...(req.body ?? {}) });

/* Workflows and statuses (permission checked in the service, from the record's workspace). */
export const addStatus = async (req: Request, res: Response) => { res.status(201).json(await config.createStatus(user(req), id(req), parse(createStatusSchema, body(req)))) }
export const patchStatus = async (req: Request, res: Response) => { res.status(200).json(await config.updateStatus(user(req), id(req), parse(updateStatusSchema, body(req)))) }
export const orderStatuses = async (req: Request, res: Response) => { res.status(200).json(await config.reorderStatuses(user(req), id(req), parse(reorderSchema, body(req)).ids)) }
export const removeStatus = async (req: Request, res: Response) => { res.status(200).json(await config.deleteStatus(user(req), id(req), parse(deleteWithMoveSchema, body(req)).moveTo)) }
export const transitions = async (req: Request, res: Response) => { res.status(200).json(await config.getTransitions(user(req), id(req))) }
export const putTransitions = async (req: Request, res: Response) => { res.status(200).json(await config.setTransitions(user(req), id(req), parse(transitionsSchema, body(req)))) }

/* Issue types and priorities. Workspace-scoped routes run after workspaceMemberMiddleware + workflow.edit. */
export const addIssueType = async (req: Request, res: Response) => { res.status(201).json(await config.createIssueType(id(req), parse(createIssueTypeSchema, body(req)))) }
export const orderIssueTypes = async (req: Request, res: Response) => { res.status(200).json(await config.reorderIssueTypes(id(req), parse(reorderSchema, body(req)).ids)) }
export const patchIssueType = async (req: Request, res: Response) => { res.status(200).json(await config.updateIssueType(user(req), id(req), parse(updateIssueTypeSchema, body(req)))) }
export const removeIssueType = async (req: Request, res: Response) => { res.status(200).json(await config.deleteIssueType(user(req), id(req), parse(deleteWithMoveSchema, body(req)).moveTo)) }

export const addPriority = async (req: Request, res: Response) => { res.status(201).json(await config.createPriority(id(req), parse(createPrioritySchema, body(req)))) }
export const orderPriorities = async (req: Request, res: Response) => { res.status(200).json(await config.reorderPriorities(id(req), parse(reorderSchema, body(req)).ids)) }
export const patchPriority = async (req: Request, res: Response) => { res.status(200).json(await config.updatePriority(user(req), id(req), parse(updatePrioritySchema, body(req)))) }
export const removePriority = async (req: Request, res: Response) => { res.status(200).json(await config.deletePriority(user(req), id(req), parse(deletePrioritySchema, body(req)).moveTo)) }

export const patchLabel = async (req: Request, res: Response) => { res.status(200).json(await config.updateLabel(user(req), id(req), parse(updateLabelSchema, body(req)))) }
export const patchSettings = async (req: Request, res: Response) => { res.status(200).json(await config.updateWorkspaceSettings(id(req), parse(updateWorkspaceSettingsSchema, body(req)))) }
