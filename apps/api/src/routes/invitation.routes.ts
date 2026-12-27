import { Router } from "express";
import { accept, preview, resend, revoke } from "../controllers/member.controller.js";
import { authMiddleware } from "../middleware/auth.middleware.js";

const router = Router();

// By link: the token is the secret. Preview is public so the invite page works before sign-in.
router.get("/token/:token", preview);
router.post("/token/:token/accept", authMiddleware, accept);

// By id: for people managing invitations.
router.post("/:id/resend", authMiddleware, resend);
router.delete("/:id", authMiddleware, revoke);

export default router;
