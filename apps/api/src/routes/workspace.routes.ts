import { Router } from "express";
import {
    create,
    list,
    config,
    permissions,
} from "../controllers/workspace.controller.js";
import { listByWorkspace } from "../controllers/project.controller.js";
import { addLabel, getByKey, labels, listByWorkspace as listIssues } from "../controllers/task.controller.js";
import { authMiddleware } from "../middleware/auth.middleware.js";
import { requireWorkspacePermission, workspaceMemberMiddleware } from "../middleware/workspace.middleware.js";
import { PERM } from "../services/access.service.js";
import { create as createRole, roles } from "../controllers/role.controller.js";
import { addIssueType, addPriority, orderIssueTypes, orderPriorities, patchSettings } from "../controllers/config.controller.js";
import { dashboard } from "../controllers/dashboard.controller.js";
import { count as unreadNotifications, list as notifications, readAll as readAllNotifications } from "../controllers/notification.controller.js";
import { deleteMember, invitations, invite as inviteByEmail, members, patchMember } from "../controllers/member.controller.js";

const router = Router();

router.post("/", authMiddleware, create);
router.get("/", authMiddleware, list);
router.get("/:id/permissions", authMiddleware, workspaceMemberMiddleware, permissions);
router.get("/:id/members", authMiddleware, workspaceMemberMiddleware, members);
router.patch("/:id/members/:userId", authMiddleware, workspaceMemberMiddleware, patchMember);
router.delete("/:id/members/:userId", authMiddleware, workspaceMemberMiddleware, deleteMember);
router.get("/:id/dashboard", authMiddleware, workspaceMemberMiddleware, dashboard);
router.get("/:id/notifications", authMiddleware, workspaceMemberMiddleware, notifications);
router.get("/:id/notifications/unread-count", authMiddleware, workspaceMemberMiddleware, unreadNotifications);
router.post("/:id/notifications/read-all", authMiddleware, workspaceMemberMiddleware, readAllNotifications);
router.get("/:id/roles", authMiddleware, workspaceMemberMiddleware, roles);
router.post("/:id/roles", authMiddleware, workspaceMemberMiddleware, createRole);
router.get("/:id/invitations", authMiddleware, workspaceMemberMiddleware, invitations);
router.post("/:id/invitations", authMiddleware, workspaceMemberMiddleware, inviteByEmail);
router.get("/:id/config", authMiddleware, workspaceMemberMiddleware, config);
router.get("/:id/projects", authMiddleware, workspaceMemberMiddleware, listByWorkspace);
router.get("/:id/issues", authMiddleware, workspaceMemberMiddleware, listIssues);
router.get("/:id/issues/:key", authMiddleware, workspaceMemberMiddleware, getByKey);
router.get("/:id/labels", authMiddleware, workspaceMemberMiddleware, labels);
router.post("/:id/labels", authMiddleware, workspaceMemberMiddleware, requireWorkspacePermission(PERM.issueEdit), addLabel);
router.patch("/:id/settings", authMiddleware, workspaceMemberMiddleware, requireWorkspacePermission(PERM.memberManage), patchSettings);
router.post("/:id/issue-types", authMiddleware, workspaceMemberMiddleware, requireWorkspacePermission(PERM.workflowEdit), addIssueType);
router.put("/:id/issue-types/order", authMiddleware, workspaceMemberMiddleware, requireWorkspacePermission(PERM.workflowEdit), orderIssueTypes);
router.post("/:id/priorities", authMiddleware, workspaceMemberMiddleware, requireWorkspacePermission(PERM.workflowEdit), addPriority);
router.put("/:id/priorities/order", authMiddleware, workspaceMemberMiddleware, requireWorkspacePermission(PERM.workflowEdit), orderPriorities);

export default router;
