import { Router } from "express";
import { removeComment, removeLabel, updateComment } from "../controllers/task.controller.js";
import { patchLabel } from "../controllers/config.controller.js";
import { authMiddleware } from "../middleware/auth.middleware.js";

/** Comments and labels addressed by their own id. */
export const commentRoutes = Router()
    .patch("/:id", authMiddleware, updateComment)
    .delete("/:id", authMiddleware, removeComment);

export const labelRoutes = Router().delete("/:id", authMiddleware, removeLabel).patch("/:id", authMiddleware, patchLabel);
