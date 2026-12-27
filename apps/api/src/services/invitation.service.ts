import { createHash, randomBytes } from "node:crypto";
import prisma from "../lib/prisma.js";
import { AppError, badRequest, conflict, forbidden, notFound } from "../lib/errors.js";
import { PERM, getPermissions, requirePermission } from "./access.service.js";
import { addMember } from "./member.service.js";
import { getSystemRoleId } from "./lookup.service.js";

export const INVITE_DAYS = 7;
const DAY = 86_400_000;

const hash = (token: string) => createHash("sha256").update(token).digest("hex");
/** A fresh token and its expiry. Only the hash is stored, so the token is shown once. */
const newToken = () => {
    const token = randomBytes(32).toString("base64url");
    return { token, tokenHash: hash(token), expiresAt: new Date(Date.now() + INVITE_DAYS * DAY) };
};

const include = {
    role: { select: { id: true, name: true, color: true } },
    invitedBy: { select: { id: true, name: true } },
} as const;

type Row = Awaited<ReturnType<typeof prisma.invitation.findFirstOrThrow<{ include: typeof include }>>>;
const toDto = ({ tokenHash: _hash, ...row }: Row) => ({ ...row, expired: row.expiresAt.getTime() < Date.now() });

/* ------------------------------- Management ------------------------------- */

export async function listInvitations(userId: string, workspaceId: string) {
    await requirePermission(userId, workspaceId, PERM.memberInvite);
    const rows = await prisma.invitation.findMany({ where: { workspaceId, acceptedAt: null }, include, orderBy: { createdAt: "desc" } });
    return rows.map(toDto);
}

/**
 * Invite an email with a role (default Member). Inviting with any role except Member or Viewer
 * needs member.manage; the Owner role can't be given by invitation.
 * Inviting an email that already has a pending invitation refreshes it (new link, new expiry).
 */
export async function createInvitation(userId: string, workspaceId: string, input: { email: string; roleId?: string }) {
    const keys = await getPermissions(userId, workspaceId);
    if (!keys.has(PERM.memberInvite)) throw forbidden("You don't have permission to do this");

    const email = input.email.trim().toLowerCase();
    const roleId = input.roleId ?? (await getSystemRoleId(workspaceId, "member"));
    const role = await prisma.role.findFirst({ where: { id: roleId, workspaceId }, select: { systemKey: true } });
    if (!role) throw badRequest("That role does not exist in this workspace");
    if (role.systemKey === "owner") throw badRequest("The Owner role can't be given by invitation");
    if (role.systemKey !== "member" && role.systemKey !== "viewer" && !keys.has(PERM.memberManage)) {
        throw forbidden("You can only invite people as Member or Viewer");
    }

    const already = await prisma.workspaceMember.findFirst({ where: { workspaceId, user: { email } } });
    if (already) throw conflict(`${email} is already a member of this workspace`);

    const { token, ...secret } = newToken();
    const pending = await prisma.invitation.findFirst({ where: { workspaceId, email, acceptedAt: null } });
    const row = pending
        ? await prisma.invitation.update({ where: { id: pending.id }, data: { ...secret, roleId, invitedById: userId }, include })
        : await prisma.invitation.create({ data: { ...secret, workspaceId, email, roleId, invitedById: userId }, include });
    return { invitation: toDto(row), token };
}

async function loadPending(userId: string, invitationId: string) {
    const row = await prisma.invitation.findUnique({ where: { id: invitationId } });
    if (!row || row.acceptedAt) throw notFound("Invitation not found");
    await requirePermission(userId, row.workspaceId, PERM.memberInvite);
    return row;
}

/** A new link and a fresh expiry. The old link stops working. */
export async function resendInvitation(userId: string, invitationId: string) {
    await loadPending(userId, invitationId);
    const { token, ...secret } = newToken();
    const row = await prisma.invitation.update({ where: { id: invitationId }, data: secret, include });
    return { invitation: toDto(row), token };
}

export async function revokeInvitation(userId: string, invitationId: string) {
    await loadPending(userId, invitationId);
    await prisma.invitation.delete({ where: { id: invitationId } });
    return { revoked: invitationId };
}

/* --------------------------------- By link -------------------------------- */

const gone = (message: string) => new AppError(410, message);

async function byToken(token: string) {
    const row = await prisma.invitation.findUnique({
        where: { tokenHash: hash(token) },
        include: { ...include, workspace: { select: { id: true, name: true } } },
    });
    if (!row) throw notFound("This invitation link is not valid. It may have been revoked or replaced by a newer one.");
    return row;
}

/** Public: what the invite page shows before sign-in. */
export async function previewInvitation(token: string) {
    const row = await byToken(token);
    return {
        email: row.email,
        workspace: row.workspace,
        role: row.role,
        invitedBy: row.invitedBy,
        expiresAt: row.expiresAt,
        expired: row.expiresAt.getTime() < Date.now(),
        accepted: !!row.acceptedAt,
    };
}

/** Join the workspace. Only the user whose email was invited can accept. */
export async function acceptInvitation(userId: string, token: string) {
    const row = await byToken(token);
    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true } });
    if (user.email.toLowerCase() !== row.email) {
        throw forbidden(`This invitation was sent to ${row.email}. Sign in with that email to accept it.`);
    }
    const member = await prisma.workspaceMember.findUnique({ where: { userId_workspaceId: { userId, workspaceId: row.workspaceId } } });
    const result = { workspaceId: row.workspaceId, workspaceName: row.workspace.name };
    if (row.acceptedAt) {
        if (member) return result;
        throw gone("This invitation has already been used");
    }
    if (row.expiresAt.getTime() < Date.now()) throw gone("This invitation has expired. Ask for a new one.");

    await prisma.$transaction(async (tx) => {
        if (!member) await addMember(tx, row.workspaceId, userId, row.roleId);
        await tx.invitation.update({ where: { id: row.id }, data: { acceptedAt: new Date() } });
    });
    return result;
}
