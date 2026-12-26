import { Router } from "express";
import { activity, comment, comments, getOne, move, remove, update } from "../controllers/task.controller.js";
import { authMiddleware } from "../middleware/auth.middleware.js";

const router = Router();

router.get("/:id", authMiddleware, getOne);
router.patch("/:id", authMiddleware, update);
router.delete("/:id", authMiddleware, remove);
router.patch("/:id/move", authMiddleware, move);
router.get("/:id/comments", authMiddleware, comments);
router.post("/:id/comments", authMiddleware, comment);
router.get("/:id/activity", authMiddleware, activity);

export default router;
