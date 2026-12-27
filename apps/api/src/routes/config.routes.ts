import { Router } from "express";
import * as c from "../controllers/config.controller.js";
import { authMiddleware } from "../middleware/auth.middleware.js";

/** Configuration addressed by its own id; each handler checks workflow.edit on the record's workspace. */
export const workflowRoutes = Router()
    .post("/:id/statuses", authMiddleware, c.addStatus)
    .put("/:id/statuses/order", authMiddleware, c.orderStatuses)
    .get("/:id/transitions", authMiddleware, c.transitions)
    .put("/:id/transitions", authMiddleware, c.putTransitions);

export const statusRoutes = Router().patch("/:id", authMiddleware, c.patchStatus).delete("/:id", authMiddleware, c.removeStatus);
export const issueTypeRoutes = Router().patch("/:id", authMiddleware, c.patchIssueType).delete("/:id", authMiddleware, c.removeIssueType);
export const priorityRoutes = Router().patch("/:id", authMiddleware, c.patchPriority).delete("/:id", authMiddleware, c.removePriority);
