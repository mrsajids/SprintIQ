import { Router } from "express";

import {
    register,
    verifyEmail,
    forgotPassword,
    resetPassword,
    login,
    refresh,
    logout,
} from "../controllers/auth.controller.js";
import { googleCallback, googleExchange, googleStart, providers } from "../controllers/google.controller.js";

const router = Router();

router.post("/register", register);
router.post("/verify-email", verifyEmail);
router.post("/forgot-password", forgotPassword);
router.post("/reset-password", resetPassword);
router.post("/login", login);
router.post("/refresh", refresh);
router.post("/logout", logout);

router.get("/providers", providers);
router.get("/google", googleStart);
router.get("/google/callback", googleCallback);
router.post("/google/exchange", googleExchange);

export default router;
