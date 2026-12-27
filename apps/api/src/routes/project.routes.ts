import { Router } from "express";
import { create, favorite, getOne, unfavorite, update } from "../controllers/project.controller.js";
import {
    create as createTaskController,
    getBoard as getBoardController,
} from "../controllers/task.controller.js";
import {
    create as createSprintController,
    listByProject as listSprintsController,
} from "../controllers/sprint.controller.js";
import { addProjectMember, deleteProjectMember, patchProjectMember, projectMembers } from "../controllers/role.controller.js";
import { breakdown, burndown, velocity } from "../controllers/report.controller.js";
import { addMilestone, milestones, timeline } from "../controllers/timeline.controller.js";
import { authMiddleware } from "../middleware/auth.middleware.js";
import { requireWorkspacePermission, workspaceMemberMiddleware } from "../middleware/workspace.middleware.js";
import { PERM } from "../services/access.service.js";

const router = Router();

router.post("/", authMiddleware, workspaceMemberMiddleware, requireWorkspacePermission(PERM.projectCreate), create);
router.get("/:id", authMiddleware, getOne);
router.patch("/:id", authMiddleware, update);
router.put("/:id/favorite", authMiddleware, favorite);
router.delete("/:id/favorite", authMiddleware, unfavorite);
router.post("/:id/tasks", authMiddleware, createTaskController);
router.get("/:id/board", authMiddleware, getBoardController);
router.get("/:id/sprints", authMiddleware, listSprintsController);
router.post("/:id/sprints", authMiddleware, createSprintController);
router.get("/:id/members", authMiddleware, projectMembers);
router.post("/:id/members", authMiddleware, addProjectMember);
router.patch("/:id/members/:userId", authMiddleware, patchProjectMember);
router.delete("/:id/members/:userId", authMiddleware, deleteProjectMember);
router.get("/:id/reports/burndown", authMiddleware, burndown);
router.get("/:id/reports/velocity", authMiddleware, velocity);
router.get("/:id/reports/breakdown", authMiddleware, breakdown);
router.get("/:id/timeline", authMiddleware, timeline);
router.get("/:id/milestones", authMiddleware, milestones);
router.post("/:id/milestones", authMiddleware, addMilestone);

export default router;
