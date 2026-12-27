import "dotenv/config";

import app from "./app.js";
import { connectRedis } from "./lib/redis.js";
import { connectPrisma } from "./lib/prisma.js";

const PORT = Number(process.env.PORT) || 3000;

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
