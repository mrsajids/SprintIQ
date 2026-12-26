import { Router } from "express";
import {
    create,
    list,
    invite,
    config,
} from "../controllers/workspace.controller.js";
import { listByWorkspace } from "../controllers/project.controller.js";
import { addLabel, getByKey, labels, listByWorkspace as listIssues } from "../controllers/task.controller.js";
import { authMiddleware } from "../middleware/auth.middleware.js";
import { workspaceMemberMiddleware } from "../middleware/workspace.middleware.js";

const router = Router();

router.post("/", authMiddleware, create);
router.get("/", authMiddleware, list);
router.post("/:id/invite", authMiddleware, workspaceMemberMiddleware, invite);
router.get("/:id/config", authMiddleware, workspaceMemberMiddleware, config);
router.get("/:id/projects", authMiddleware, workspaceMemberMiddleware, listByWorkspace);
router.get("/:id/issues", authMiddleware, workspaceMemberMiddleware, listIssues);
router.get("/:id/issues/:key", authMiddleware, workspaceMemberMiddleware, getByKey);
router.get("/:id/labels", authMiddleware, workspaceMemberMiddleware, labels);
router.post("/:id/labels", authMiddleware, workspaceMemberMiddleware, addLabel);

export default router;
