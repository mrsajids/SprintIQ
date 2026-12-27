import { execSync } from "node:child_process";
import pg from "pg";

/** Runs a statement on the server's `postgres` database. */
async function admin(sql: string) {
    const url = new URL(process.env.TEST_DATABASE_URL!);
    url.pathname = "/postgres";
    const client = new pg.Client({ connectionString: url.toString() });
    await client.connect();
    try {
        await client.query(sql);
    } finally {
        await client.end();
    }
}

export async function setup() {
    await admin("DROP DATABASE IF EXISTS sprintiq_vitest WITH (FORCE)");
    await admin("CREATE DATABASE sprintiq_vitest");
    execSync("npx prisma migrate deploy", {
        env: { ...process.env, DATABASE_URL: process.env.TEST_DATABASE_URL },
        stdio: "pipe",
    });
    return async () => {
        await admin("DROP DATABASE IF EXISTS sprintiq_vitest WITH (FORCE)");
    };
}
