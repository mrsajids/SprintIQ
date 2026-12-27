import { Router } from "express";
import { remove, update } from "../controllers/role.controller.js";
import { authMiddleware } from "../middleware/auth.middleware.js";

const router = Router();

router.patch("/:id", authMiddleware, update);
router.delete("/:id", authMiddleware, remove);

export default router;
