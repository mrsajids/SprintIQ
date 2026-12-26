import { Router } from "express";
import { complete, remove, start, update } from "../controllers/sprint.controller.js";
import { authMiddleware } from "../middleware/auth.middleware.js";

const router = Router();

router.patch("/:id", authMiddleware, update);
router.delete("/:id", authMiddleware, remove);
router.post("/:id/start", authMiddleware, start);
router.post("/:id/complete", authMiddleware, complete);

export default router;
