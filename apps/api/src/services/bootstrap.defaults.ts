import type { IssueTypeLevel, PermissionScope, StatusCategory } from "../generated/prisma/client.js";

/**
 * What every new workspace starts with. These must stay the same as the
 * backfill in migrations/20261226120000_phase1_data_model, so workspaces made
 * before and after Phase 1 look identical. Users can change all of it later.
 */

export const PERMISSIONS: { key: string; label: string; description: string; scope: PermissionScope }[] = [
    { key: "project.create", label: "Create projects", description: "Start new projects in the workspace", scope: "WORKSPACE" },
    { key: "member.invite", label: "Invite members", description: "Send invitations to new people", scope: "WORKSPACE" },
    { key: "member.manage", label: "Manage members & roles", description: "Change roles, remove members, edit roles", scope: "WORKSPACE" },
    { key: "workflow.edit", label: "Edit workflows", description: "Add, rename and reorder statuses", scope: "WORKSPACE" },
    { key: "settings.billing", label: "Billing", description: "Change plan and payment details", scope: "WORKSPACE" },
    { key: "project.edit", label: "Edit project", description: "Change project settings and the project team", scope: "PROJECT" },
    { key: "project.delete", label: "Delete project", description: "Archive or delete the project", scope: "PROJECT" },
    { key: "issue.create", label: "Create issues", description: "Create issues and subtasks", scope: "PROJECT" },
    { key: "issue.edit", label: "Edit issues", description: "Change fields, status and assignee", scope: "PROJECT" },
    { key: "comment.create", label: "Comment", description: "Add comments to issues", scope: "PROJECT" },
    { key: "issue.delete", label: "Delete issues", description: "Permanently remove issues", scope: "PROJECT" },
    { key: "sprint.manage", label: "Manage sprints", description: "Create, start and complete sprints", scope: "PROJECT" },
];

const ALL_PERMISSIONS = PERMISSIONS.map((p) => p.key);

export type SystemRoleKey = "owner" | "admin" | "member" | "viewer";

export const ROLES: { systemKey: SystemRoleKey; name: string; description: string; color: string; permissions: string[] }[] = [
    { systemKey: "owner", name: "Owner", description: "Full access to everything, including billing. One per workspace.", color: "#6366f1", permissions: ALL_PERMISSIONS },
    { systemKey: "admin", name: "Admin", description: "Manages people, projects and workflows. No billing access.", color: "#0ea5e9", permissions: ALL_PERMISSIONS.filter((k) => k !== "settings.billing") },
    { systemKey: "member", name: "Member", description: "Day-to-day work: create and edit issues, run sprints.", color: "#64748b", permissions: ["member.invite", "issue.create", "issue.edit", "comment.create", "sprint.manage"] },
    { systemKey: "viewer", name: "Viewer", description: "Read-only access. Good for stakeholders.", color: "#a1a1aa", permissions: [] },
];

export const DEFAULT_WORKFLOW_NAME = "Software development";

export const STATUSES: { name: string; category: StatusCategory; color: string; isInitial: boolean }[] = [
    { name: "Backlog", category: "BACKLOG", color: "#94a3b8", isInitial: false },
    { name: "To Do", category: "TODO", color: "#64748b", isInitial: true },
    { name: "In Progress", category: "IN_PROGRESS", color: "#3b82f6", isInitial: false },
    { name: "In Review", category: "REVIEW", color: "#a855f7", isInitial: false },
    { name: "Done", category: "DONE", color: "#22c55e", isInitial: false },
    { name: "Canceled", category: "CANCELED", color: "#a1a1aa", isInitial: false },
];

export const ISSUE_TYPES: { name: string; icon: string; color: string; level: IssueTypeLevel; isDefault: boolean }[] = [
    { name: "Epic", icon: "zap", color: "#a855f7", level: "EPIC", isDefault: false },
    { name: "Story", icon: "bookmark", color: "#22c55e", level: "STANDARD", isDefault: false },
    { name: "Task", icon: "check-square", color: "#3b82f6", level: "STANDARD", isDefault: true },
    { name: "Bug", icon: "bug", color: "#ef4444", level: "STANDARD", isDefault: false },
    { name: "Subtask", icon: "list-tree", color: "#64748b", level: "SUBTASK", isDefault: false },
];

export const PRIORITIES: { name: string; color: string; icon: string; isDefault: boolean }[] = [
    { name: "Urgent", color: "#ef4444", icon: "alert-octagon", isDefault: false },
    { name: "High", color: "#f97316", icon: "signal-high", isDefault: false },
    { name: "Medium", color: "#eab308", icon: "signal-medium", isDefault: true },
    { name: "Low", color: "#94a3b8", icon: "signal-low", isDefault: false },
];
