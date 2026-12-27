import { Router } from "express";
import { activity, comment, comments, getOne, move, remove, update } from "../controllers/task.controller.js";
import { addDependencyController, dependencies, removeDependencyController } from "../controllers/timeline.controller.js";
import { authMiddleware } from "../middleware/auth.middleware.js";

const router = Router();

router.get("/:id", authMiddleware, getOne);
router.patch("/:id", authMiddleware, update);
router.delete("/:id", authMiddleware, remove);
router.patch("/:id/move", authMiddleware, move);
router.get("/:id/comments", authMiddleware, comments);
router.post("/:id/comments", authMiddleware, comment);
router.get("/:id/activity", authMiddleware, activity);
router.get("/:id/dependencies", authMiddleware, dependencies);
router.post("/:id/dependencies", authMiddleware, addDependencyController);
router.delete("/:id/dependencies/:dependencyId", authMiddleware, removeDependencyController);

export default router;
