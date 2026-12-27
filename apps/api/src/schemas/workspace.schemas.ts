import { z } from "zod";
import { requiredString } from "./common.js";

export const createWorkspaceSchema = z.object({
    name: requiredString("Workspace name is required"),
});
