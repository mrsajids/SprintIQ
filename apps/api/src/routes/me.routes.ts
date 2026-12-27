import { Router } from "express";
import { authMiddleware } from "../middleware/auth.middleware.js";
import { getPrefs, updatePrefs } from "../controllers/me.controller.js";

const router = Router();

router.get("/preferences", authMiddleware, getPrefs);
router.patch("/preferences", authMiddleware, updatePrefs);

export default router;
