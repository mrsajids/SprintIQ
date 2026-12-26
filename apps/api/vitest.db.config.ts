import fs from "node:fs";
import dotenv from "dotenv";
import { defineConfig } from "vitest/config";

/**
 * Database-backed tests: `npm run test:db`. They run against a throwaway
 * database (`sprintiq_vitest`) on the same server as apps/api/.env, which
 * test/db/setup.ts creates from the migrations and drops afterwards.
 */
const base = fs.existsSync(".env") ? dotenv.parse(fs.readFileSync(".env")).DATABASE_URL : process.env.DATABASE_URL;
if (!base) throw new Error("DATABASE_URL is not set (apps/api/.env)");
const url = new URL(base);
url.pathname = "/sprintiq_vitest";
process.env.TEST_DATABASE_URL = url.toString();

export default defineConfig({
    test: {
        include: ["test/db/**/*.dbtest.ts"],
        globalSetup: ["test/db/setup.ts"],
        env: { DATABASE_URL: url.toString() },
        fileParallelism: false,
        testTimeout: 30_000,
        hookTimeout: 120_000,
    },
});
