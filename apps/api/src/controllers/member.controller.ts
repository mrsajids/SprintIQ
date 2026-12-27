import type { Request, Response } from "express";
import { parse, requireUserId, routeParam } from "../lib/validate.js";
import { createInvitationSchema, updateMemberSchema } from "../schemas/member.schemas.js";
import { listMembers, removeMember, updateMember } from "../services/member.service.js";
import {
    acceptInvitation, createInvitation, listInvitations, previewInvitation, resendInvitation, revokeInvitation,
} from "../services/invitation.service.js";

// Members: workspaceMemberMiddleware has checked the workspace and membership.
export async function members(req: Request, res: Response) {
    res.status(200).json(await listMembers(routeParam(req)));
}

export async function patchMember(req: Request, res: Response) {
    const input = parse(updateMemberSchema, req.body);
    res.status(200).json(await updateMember(requireUserId(req), routeParam(req), routeParam(req, "userId"), input));
}

export async function deleteMember(req: Request, res: Response) {
    res.status(200).json(await removeMember(requireUserId(req), routeParam(req), routeParam(req, "userId")));
}

// Invitations
export async function invitations(req: Request, res: Response) {
    res.status(200).json(await listInvitations(requireUserId(req), routeParam(req)));
}

export async function invite(req: Request, res: Response) {
    const input = parse(createInvitationSchema, req.body);
    res.status(201).json(await createInvitation(requireUserId(req), routeParam(req), input));
}

export async function resend(req: Request, res: Response) {
    res.status(200).json(await resendInvitation(requireUserId(req), routeParam(req)));
}

export async function revoke(req: Request, res: Response) {
    res.status(200).json(await revokeInvitation(requireUserId(req), routeParam(req)));
}

export async function preview(req: Request, res: Response) {
    res.status(200).json(await previewInvitation(routeParam(req, "token")));
}

export async function accept(req: Request, res: Response) {
    res.status(200).json(await acceptInvitation(requireUserId(req), routeParam(req, "token")));
}
