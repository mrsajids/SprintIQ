import type { Request, Response } from "express";
import { parse, requireUserId, routeParam } from "../lib/validate.js";
import {
    addProjectMemberSchema, createRoleSchema, deleteRoleSchema, updateProjectMemberSchema, updateRoleSchema,
} from "../schemas/role.schemas.js";
import {
    createRole, deleteRole, listProjectMembers, listRoles, removeProjectMember, setProjectMember, updateRole,
} from "../services/role.service.js";

// workspaceMemberMiddleware has checked membership for the list.
export async function roles(req: Request, res: Response) {
    res.status(200).json(await listRoles(routeParam(req)));
}

export async function create(req: Request, res: Response) {
    const input = parse(createRoleSchema, req.body);
    res.status(201).json(await createRole(requireUserId(req), routeParam(req), input));
}

export async function update(req: Request, res: Response) {
    const input = parse(updateRoleSchema, req.body);
    res.status(200).json(await updateRole(requireUserId(req), routeParam(req), input));
}

export async function remove(req: Request, res: Response) {
    const { reassignTo } = parse(deleteRoleSchema, req.body ?? {});
    res.status(200).json(await deleteRole(requireUserId(req), routeParam(req), reassignTo));
}

export async function projectMembers(req: Request, res: Response) {
    res.status(200).json(await listProjectMembers(requireUserId(req), routeParam(req)));
}

export async function addProjectMember(req: Request, res: Response) {
    const { userId, roleId } = parse(addProjectMemberSchema, req.body);
    res.status(200).json(await setProjectMember(requireUserId(req), routeParam(req), userId, roleId));
}

export async function patchProjectMember(req: Request, res: Response) {
    const { roleId } = parse(updateProjectMemberSchema, req.body);
    res.status(200).json(await setProjectMember(requireUserId(req), routeParam(req), routeParam(req, "userId"), roleId));
}

export async function deleteProjectMember(req: Request, res: Response) {
    res.status(200).json(await removeProjectMember(requireUserId(req), routeParam(req), routeParam(req, "userId")));
}
