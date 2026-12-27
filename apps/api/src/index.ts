import "dotenv/config";

import express from "express";
import cors from "cors";

import authRoutes from "./routes/auth.routes.js";
import workspaceRoutes from "./routes/workspace.routes.js";
import projectRoutes from "./routes/project.routes.js";
import taskRoutes from "./routes/task.routes.js";
import sprintRoutes from "./routes/sprint.routes.js";
import meRoutes from "./routes/me.routes.js";
import invitationRoutes from "./routes/invitation.routes.js";
import roleRoutes from "./routes/role.routes.js";
import notificationRoutes from "./routes/notification.routes.js";
import milestoneRoutes from "./routes/milestone.routes.js";
import { issueTypeRoutes, priorityRoutes, statusRoutes, workflowRoutes } from "./routes/config.routes.js";
import { commentRoutes, labelRoutes } from "./routes/comment.routes.js";
import { errorHandler, notFoundHandler } from "./middleware/error.middleware.js";
import { connectRedis } from "./lib/redis.js";
import { connectPrisma } from "./lib/prisma.js";

const PORT = Number(process.env.PORT) || 3000;

// Comma-separated list of browser origins allowed to call the API cross-origin.
// Production serves the web app and API from one origin, so this only matters
// when they are hosted separately.
const CORS_ORIGINS = (process.env.CORS_ORIGINS ?? "http://localhost:5173")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

const app = express();

app.use(cors({ origin: CORS_ORIGINS }));
app.use(express.json());

app.get("/api/health", (_req, res) => {
    res.json({ status: "ok" });
});

app.use("/api/auth", authRoutes);
app.use("/api/workspaces", workspaceRoutes);
app.use("/api/projects", projectRoutes);
app.use("/api/tasks", taskRoutes);
app.use("/api/sprints", sprintRoutes);
app.use("/api/me", meRoutes);
app.use("/api/invitations", invitationRoutes);
app.use("/api/roles", roleRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/milestones", milestoneRoutes);
app.use("/api/workflows", workflowRoutes);
app.use("/api/statuses", statusRoutes);
app.use("/api/issue-types", issueTypeRoutes);
app.use("/api/priorities", priorityRoutes);
app.use("/api/comments", commentRoutes);
app.use("/api/labels", labelRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

async function startServer() {
    try {
        console.log("[startup] Checking dependencies...");
        await Promise.all([connectRedis(), connectPrisma()]);

        app.listen(PORT, () => {
            console.log(`API running on http://localhost:${PORT}`);
            console.log("Health endpoint: /api/health");
        });
    } catch (error) {
        console.error("Failed to start API:", error);
        process.exit(1);
    }
}

startServer();
