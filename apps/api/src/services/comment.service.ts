import prisma from "../lib/prisma.js";
import { conflict, forbidden, notFound } from "../lib/errors.js";
import { Prisma } from "../generated/prisma/client.js";
import { PERM, getPermissions, requirePermission, type PermissionKey } from "./access.service.js";
import { logActivity, listTaskActivity } from "./activity.service.js";

const author = { select: { id: true, name: true, avatarColor: true } } as const;

async function taskForMember(userId: string, taskId: string, permission?: PermissionKey) {
    const task = await prisma.task.findUnique({
        where: { id: taskId },
        select: { id: true, projectId: true, project: { select: { workspaceId: true } } },
    });
    if (!task) throw notFound("Task not found");
    const keys = await getPermissions(userId, task.project.workspaceId, task.projectId);
    if (permission && !keys.has(permission)) throw forbidden("You don't have permission to do this");
    return { ...task, keys };
}

/* -------------------------------- Comments -------------------------------- */

export async function listComments(userId: string, taskId: string) {
    await taskForMember(userId, taskId);
    return prisma.comment.findMany({ where: { taskId }, orderBy: { createdAt: "asc" }, include: { author } });
}

export async function addComment(userId: string, taskId: string, body: string) {
    const task = await taskForMember(userId, taskId, PERM.commentCreate);
    return prisma.$transaction(async (tx) => {
        const comment = await tx.comment.create({ data: { taskId, authorId: userId, body }, include: { author } });
        await logActivity(tx, { workspaceId: task.project.workspaceId, projectId: task.projectId, taskId, actorId: userId }, [
            { action: "COMMENTED", toValue: comment.id },
        ]);
        return comment;
    });
}

/**
 * Only the author may edit a comment, and only while they can still comment.
 * Deleting is also allowed for people who manage members (moderation).
 */
async function ownComment(userId: string, commentId: string, moderate = false) {
    const comment = await prisma.comment.findUnique({ where: { id: commentId }, select: { authorId: true, taskId: true } });
    if (!comment) throw notFound("Comment not found");
    const { keys } = await taskForMember(userId, comment.taskId);
    if (moderate && keys.has(PERM.memberManage)) return;
    if (comment.authorId !== userId) throw forbidden("You can only change your own comments");
    if (!keys.has(PERM.commentCreate)) throw forbidden("You don't have permission to do this");
}

export async function editComment(userId: string, commentId: string, body: string) {
    await ownComment(userId, commentId);
    return prisma.comment.update({ where: { id: commentId }, data: { body, editedAt: new Date() }, include: { author } });
}

export async function deleteComment(userId: string, commentId: string) {
    await ownComment(userId, commentId, true);
    await prisma.comment.delete({ where: { id: commentId } });
}

/* -------------------------------- Activity -------------------------------- */

export async function getTaskActivity(userId: string, taskId: string) {
    await taskForMember(userId, taskId);
    return listTaskActivity(taskId);
}

/* --------------------------------- Labels --------------------------------- */

// Membership (and for create, issue.edit) is checked by middleware for list/create.
export function listLabels(workspaceId: string) {
    return prisma.label.findMany({ where: { workspaceId }, orderBy: { name: "asc" } });
}

export async function createLabel(workspaceId: string, name: string, color: string) {
    try {
        return await prisma.label.create({ data: { workspaceId, name, color } });
    } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
            throw conflict(`A label named "${name}" already exists`);
        }
        throw error;
    }
}

export async function deleteLabel(userId: string, labelId: string) {
    const label = await prisma.label.findUnique({ where: { id: labelId }, select: { workspaceId: true } });
    if (!label) throw notFound("Label not found");
    await requirePermission(userId, label.workspaceId, PERM.workflowEdit);
    await prisma.label.delete({ where: { id: labelId } });
}
