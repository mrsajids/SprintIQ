import { Router } from "express";
import { read } from "../controllers/notification.controller.js";
import { authMiddleware } from "../middleware/auth.middleware.js";

const router = Router();

// Only the recipient can mark their own notification.
router.post("/:id/read", authMiddleware, read);

export default router;
