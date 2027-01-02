import "dotenv/config";

/** Where the web app is served, without a trailing slash. Used in emails and redirects. */
export const APP_URL = (process.env.APP_URL || "http://localhost:5173").replace(/\/+$/, "");
