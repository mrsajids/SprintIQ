import { defineConfig, mergeConfig } from "vitest/config";
import db from "./vitest.db.config.js";

/**
 * Coverage of unit and database tests together: `npm run test:coverage`.
 * Writes a text summary to the console and an HTML report to coverage/.
 */
export default mergeConfig(
    db,
    defineConfig({
        test: {
            include: ["test/**/*.test.ts", "test/db/**/*.dbtest.ts"],
            coverage: {
                provider: "v8",
                include: ["src/**/*.ts"],
                exclude: ["src/generated/**", "src/index.ts"],
                reporter: ["text-summary", "text", "html"],
                reportsDirectory: "coverage",
            },
        },
    }),
);
