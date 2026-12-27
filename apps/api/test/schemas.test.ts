import { describe, expect, it } from "vitest";
import {
    createIssueTypeSchema, createStatusSchema, reorderSchema, transitionsSchema, updatePrioritySchema, updateStatusSchema, updateWorkspaceSettingsSchema,
} from "../src/schemas/config.schemas.js";
import { addDependencySchema, createMilestoneSchema, updateMilestoneSchema } from "../src/schemas/timeline.schemas.js";

const ok = (schema: { safeParse: (v: unknown) => { success: boolean } }, v: unknown) => schema.safeParse(v).success;

describe("config schemas", () => {
    it("statuses: category, colour and WIP limit", () => {
        expect(ok(createStatusSchema, { name: "QA", category: "REVIEW", color: "#336699" })).toBe(true);
        expect(ok(createStatusSchema, { name: " ", category: "REVIEW", color: "#336699" })).toBe(false);
        expect(ok(createStatusSchema, { name: "QA", category: "LATER", color: "#336699" })).toBe(false);
        expect(ok(createStatusSchema, { name: "QA", category: "TODO", color: "blue" })).toBe(false);
        expect(ok(updateStatusSchema, { wipLimit: null })).toBe(true);
        expect(ok(updateStatusSchema, { wipLimit: 0 })).toBe(false);
        expect(ok(updateStatusSchema, { wipLimit: 2.5 })).toBe(false);
        expect(ok(updateStatusSchema, { isInitial: false })).toBe(false);
        expect(ok(updateStatusSchema, {})).toBe(false);
    });

    it("reorder ids and transitions", () => {
        expect(ok(reorderSchema, { ids: ["a", "b"] })).toBe(true);
        expect(ok(reorderSchema, { ids: ["a", "a"] })).toBe(false);
        expect(ok(reorderSchema, { ids: [] })).toBe(false);
        expect(ok(transitionsSchema, { transitions: [] })).toBe(true);
        expect(ok(transitionsSchema, { transitions: [{ from: "a", to: "a" }] })).toBe(false);
    });

    it("issue types, priorities and workspace settings", () => {
        expect(ok(createIssueTypeSchema, { name: "Chore", icon: "wrench", color: "#777777", level: "STANDARD" })).toBe(true);
        expect(ok(createIssueTypeSchema, { name: "Chore", icon: "Wrench Icon", color: "#777777", level: "STANDARD" })).toBe(false);
        expect(ok(updatePrioritySchema, { isDefault: false })).toBe(true);
        expect(ok(updatePrioritySchema, { icon: null })).toBe(true);
        expect(ok(updateWorkspaceSettingsSchema, { timezone: "Asia/Kolkata" })).toBe(true);
        expect(ok(updateWorkspaceSettingsSchema, { timezone: "Mars/Base" })).toBe(false);
        expect(ok(updateWorkspaceSettingsSchema, { defaultSprintDays: 0 })).toBe(false);
        expect(ok(updateWorkspaceSettingsSchema, { defaultSprintDays: 61 })).toBe(false);
        expect(ok(updateWorkspaceSettingsSchema, { weekStartsOn: 7 })).toBe(false);
        expect(ok(updateWorkspaceSettingsSchema, {})).toBe(false);
    });
});

describe("timeline schemas", () => {
    it("milestones need a name and a date", () => {
        expect(ok(createMilestoneSchema, { name: "GA", date: "2027-03-01" })).toBe(true);
        expect(ok(createMilestoneSchema, { name: "GA" })).toBe(false);
        expect(ok(createMilestoneSchema, { name: "GA", date: null })).toBe(false);
        expect(ok(createMilestoneSchema, { name: "GA", date: "soon" })).toBe(false);
        expect(ok(updateMilestoneSchema, { completed: true })).toBe(true);
        expect(ok(updateMilestoneSchema, { date: null })).toBe(false);
        expect(ok(updateMilestoneSchema, {})).toBe(false);
    });

    it("a dependency names exactly one side", () => {
        expect(ok(addDependencySchema, { blockedBy: "a" })).toBe(true);
        expect(ok(addDependencySchema, { blocks: "a" })).toBe(true);
        expect(ok(addDependencySchema, { blockedBy: "a", blocks: "b" })).toBe(false);
        expect(ok(addDependencySchema, {})).toBe(false);
    });
});
