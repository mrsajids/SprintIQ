import { Router } from "express";
import { patchMilestone, removeMilestone } from "../controllers/timeline.controller.js";
import { authMiddleware } from "../middleware/auth.middleware.js";

const router = Router();

router.patch("/:id", authMiddleware, patchMilestone);
router.delete("/:id", authMiddleware, removeMilestone);

export default router;
