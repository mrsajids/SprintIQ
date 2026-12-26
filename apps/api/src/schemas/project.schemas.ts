import { z } from "zod";
import { optionalText, requiredString } from "./common.js";

export const createProjectSchema = z.object({
    workspaceId: requiredString("Workspace ID is required"),
    name: requiredString("Project name is required"),
    description: optionalText,
});

export type CreateProjectData = z.infer<typeof createProjectSchema>;
