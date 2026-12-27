-- Phase 1: data model. Moves fixed enums (TaskStatus, WorkspaceRole) into
-- configurable tables and adds the project-management model.
-- Data-preserving: new columns are added nullable, backfilled, then made
-- NOT NULL; old enum columns are dropped only after their data has moved.
-- See docs/implementation/phase-1-data-model.md for the mapping rules.

BEGIN;

-- =====================================================================
-- STEP 1: New enums and tables.
-- =====================================================================

-- CreateEnum
CREATE TYPE "StatusCategory" AS ENUM ('BACKLOG', 'TODO', 'IN_PROGRESS', 'REVIEW', 'DONE', 'CANCELED');

-- CreateEnum
CREATE TYPE "IssueTypeLevel" AS ENUM ('EPIC', 'STANDARD', 'SUBTASK');

-- CreateEnum
CREATE TYPE "ProjectMethod" AS ENUM ('SCRUM', 'KANBAN');

-- CreateEnum
CREATE TYPE "ProjectHealth" AS ENUM ('ON_TRACK', 'AT_RISK', 'OFF_TRACK', 'COMPLETED', 'PAUSED');

-- CreateEnum
CREATE TYPE "PermissionScope" AS ENUM ('WORKSPACE', 'PROJECT');

-- CreateEnum
CREATE TYPE "ThemePreference" AS ENUM ('LIGHT', 'DARK', 'SYSTEM');

-- CreateEnum
CREATE TYPE "IssueViewMode" AS ENUM ('DRAWER', 'MODAL', 'PAGE', 'SPLIT');

-- CreateEnum
CREATE TYPE "ActivityAction" AS ENUM ('CREATED', 'UPDATED', 'STATUS_CHANGED', 'ASSIGNED', 'COMMENTED', 'MOVED_TO_SPRINT', 'SPRINT_STARTED', 'SPRINT_COMPLETED', 'DELETED');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('MENTION', 'ASSIGNED', 'COMMENT', 'STATUS_CHANGED', 'SPRINT');

-- CreateTable
CREATE TABLE "UserPreference" (
    "userId" TEXT NOT NULL,
    "theme" "ThemePreference" NOT NULL DEFAULT 'SYSTEM',
    "issueView" "IssueViewMode" NOT NULL DEFAULT 'DRAWER',
    "sidebarCollapsed" BOOLEAN NOT NULL DEFAULT false,
    "lastWorkspaceId" TEXT,
    "lastProjectId" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserPreference_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "WorkspaceSetting" (
    "workspaceId" TEXT NOT NULL,
    "defaultSprintDays" INTEGER NOT NULL DEFAULT 14,
    "weekStartsOn" INTEGER NOT NULL DEFAULT 1,
    "timezone" TEXT NOT NULL DEFAULT 'UTC',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkspaceSetting_pkey" PRIMARY KEY ("workspaceId")
);

-- CreateTable
CREATE TABLE "Permission" (
    "key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "description" TEXT,
    "scope" "PermissionScope" NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "Permission_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "Role" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "systemKey" TEXT,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "color" TEXT NOT NULL,
    "builtIn" BOOLEAN NOT NULL DEFAULT false,
    "position" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Role_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RolePermission" (
    "roleId" TEXT NOT NULL,
    "permissionKey" TEXT NOT NULL,

    CONSTRAINT "RolePermission_pkey" PRIMARY KEY ("roleId","permissionKey")
);

-- CreateTable
CREATE TABLE "ProjectMember" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "roleId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProjectMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Workflow" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Workflow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkflowStatus" (
    "id" TEXT NOT NULL,
    "workflowId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" "StatusCategory" NOT NULL,
    "color" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "wipLimit" INTEGER,
    "isInitial" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "WorkflowStatus_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkflowTransition" (
    "id" TEXT NOT NULL,
    "workflowId" TEXT NOT NULL,
    "fromStatusId" TEXT NOT NULL,
    "toStatusId" TEXT NOT NULL,

    CONSTRAINT "WorkflowTransition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IssueType" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "icon" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "level" "IssueTypeLevel" NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "IssueType_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Priority" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "icon" TEXT,
    "position" INTEGER NOT NULL,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Priority_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Label" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "color" TEXT NOT NULL,

    CONSTRAINT "Label_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProjectFavorite" (
    "userId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProjectFavorite_pkey" PRIMARY KEY ("userId","projectId")
);

-- CreateTable
CREATE TABLE "Milestone" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Milestone_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TaskLabel" (
    "taskId" TEXT NOT NULL,
    "labelId" TEXT NOT NULL,

    CONSTRAINT "TaskLabel_pkey" PRIMARY KEY ("taskId","labelId")
);

-- CreateTable
CREATE TABLE "Dependency" (
    "id" TEXT NOT NULL,
    "blockerId" TEXT NOT NULL,
    "blockedId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Dependency_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Comment" (
    "id" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "editedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Comment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Activity" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "projectId" TEXT,
    "taskId" TEXT,
    "actorId" TEXT NOT NULL,
    "action" "ActivityAction" NOT NULL,
    "field" TEXT,
    "fromValue" TEXT,
    "toValue" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Activity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "recipientId" TEXT NOT NULL,
    "activityId" TEXT,
    "type" "NotificationType" NOT NULL,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- =====================================================================
-- STEP 2: New columns on existing tables. Columns that will become
-- NOT NULL are added as nullable first so existing rows survive.
-- =====================================================================

ALTER TABLE "User" ADD COLUMN "avatarColor" TEXT,
ADD COLUMN "timezone" TEXT,
ADD COLUMN "title" TEXT;

ALTER TABLE "Workspace" ADD COLUMN "slug" TEXT;

ALTER TABLE "WorkspaceMember" ADD COLUMN "capacity" INTEGER NOT NULL DEFAULT 10,
ADD COLUMN "roleId" TEXT;

ALTER TABLE "Project" ADD COLUMN "archivedAt" TIMESTAMP(3),
ADD COLUMN "color" TEXT NOT NULL DEFAULT '#6366f1',
ADD COLUMN "health" "ProjectHealth" NOT NULL DEFAULT 'ON_TRACK',
ADD COLUMN "icon" TEXT NOT NULL DEFAULT 'box',
ADD COLUMN "issueCounter" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "key" TEXT,
ADD COLUMN "leadId" TEXT,
ADD COLUMN "method" "ProjectMethod" NOT NULL DEFAULT 'SCRUM',
ADD COLUMN "startDate" TIMESTAMP(3),
ADD COLUMN "targetDate" TIMESTAMP(3),
ADD COLUMN "workflowId" TEXT;

ALTER TABLE "Sprint" ADD COLUMN "committedPoints" DOUBLE PRECISION,
ADD COLUMN "completedAt" TIMESTAMP(3);

ALTER TABLE "Task" ADD COLUMN "assigneeId" TEXT,
ADD COLUMN "completedAt" TIMESTAMP(3),
ADD COLUMN "dueDate" TIMESTAMP(3),
ADD COLUMN "epicId" TEXT,
ADD COLUMN "estimate" DOUBLE PRECISION,
ADD COLUMN "number" INTEGER,
ADD COLUMN "parentId" TEXT,
ADD COLUMN "priorityId" TEXT,
ADD COLUMN "rank" TEXT,
ADD COLUMN "startDate" TIMESTAMP(3),
ADD COLUMN "statusId" TEXT,
ADD COLUMN "typeId" TEXT;

-- =====================================================================
-- STEP 3: Backfill. Keep these defaults in step with
-- src/services/bootstrap.defaults.ts (used for new workspaces).
-- =====================================================================

-- 3a. Permission catalogue (global, fixed keys checked by code).
INSERT INTO "Permission" ("key", "label", "description", "scope", "position") VALUES
  ('project.create',   'Create projects',        'Start new projects in the workspace',       'WORKSPACE', 0),
  ('member.invite',    'Invite members',         'Send invitations to new people',            'WORKSPACE', 1),
  ('member.manage',    'Manage members & roles', 'Change roles, remove members, edit roles',  'WORKSPACE', 2),
  ('workflow.edit',    'Edit workflows',         'Add, rename and reorder statuses',          'WORKSPACE', 3),
  ('settings.billing', 'Billing',                'Change plan and payment details',           'WORKSPACE', 4),
  ('project.delete',   'Delete project',         'Archive or delete the project',             'PROJECT',   5),
  ('issue.create',     'Create issues',          'Create issues and subtasks',                'PROJECT',   6),
  ('issue.edit',       'Edit issues',            'Change fields, status and assignee',        'PROJECT',   7),
  ('issue.delete',     'Delete issues',          'Permanently remove issues',                 'PROJECT',   8),
  ('sprint.manage',    'Manage sprints',         'Create, start and complete sprints',        'PROJECT',   9);

-- 3b. Built-in roles for every workspace.
INSERT INTO "Role" ("id", "workspaceId", "systemKey", "name", "description", "color", "builtIn", "position", "updatedAt")
SELECT gen_random_uuid()::text, w."id", r.key, r.name, r.description, r.color, true, r.position, CURRENT_TIMESTAMP
FROM "Workspace" w
CROSS JOIN (VALUES
  ('owner',  'Owner',  'Full access to everything, including billing. One per workspace.', '#6366f1', 0),
  ('admin',  'Admin',  'Manages people, projects and workflows. No billing access.',        '#0ea5e9', 1),
  ('member', 'Member', 'Day-to-day work: create and edit issues, run sprints.',             '#64748b', 2),
  ('viewer', 'Viewer', 'Read-only access. Good for stakeholders.',                          '#a1a1aa', 3)
) AS r(key, name, description, color, position);

INSERT INTO "RolePermission" ("roleId", "permissionKey")
SELECT ro."id", p."key"
FROM "Role" ro
JOIN "Permission" p ON
     ro."systemKey" = 'owner'
  OR (ro."systemKey" = 'admin'  AND p."key" <> 'settings.billing')
  OR (ro."systemKey" = 'member' AND p."key" IN ('member.invite', 'issue.create', 'issue.edit', 'sprint.manage'));
-- viewer: no permissions (read-only).

-- 3c. Workspace settings and slug.
INSERT INTO "WorkspaceSetting" ("workspaceId", "updatedAt")
SELECT "id", CURRENT_TIMESTAMP FROM "Workspace";

WITH base AS (
  SELECT "id",
         COALESCE(NULLIF(trim(BOTH '-' FROM regexp_replace(lower("name"), '[^a-z0-9]+', '-', 'g')), ''), 'workspace') AS s,
         "createdAt"
  FROM "Workspace"
), numbered AS (
  SELECT "id", s, row_number() OVER (PARTITION BY s ORDER BY "createdAt", "id") AS n FROM base
)
UPDATE "Workspace" w
SET "slug" = CASE WHEN n.n = 1 THEN n.s ELSE n.s || '-' || n.n END
FROM numbered n WHERE n."id" = w."id";

-- 3d. Default workflow and statuses.
INSERT INTO "Workflow" ("id", "workspaceId", "name", "isDefault", "updatedAt")
SELECT gen_random_uuid()::text, "id", 'Software development', true, CURRENT_TIMESTAMP FROM "Workspace";

INSERT INTO "WorkflowStatus" ("id", "workflowId", "name", "category", "color", "position", "isInitial")
SELECT gen_random_uuid()::text, wf."id", s.name, s.category::"StatusCategory", s.color, s.position, s.initial
FROM "Workflow" wf
CROSS JOIN (VALUES
  ('Backlog',     'BACKLOG',     '#94a3b8', 0, false),
  ('To Do',       'TODO',        '#64748b', 1, true),
  ('In Progress', 'IN_PROGRESS', '#3b82f6', 2, false),
  ('In Review',   'REVIEW',      '#a855f7', 3, false),
  ('Done',        'DONE',        '#22c55e', 4, false),
  ('Canceled',    'CANCELED',    '#a1a1aa', 5, false)
) AS s(name, category, color, position, initial);
-- No WorkflowTransition rows: an empty transition list means any move is allowed.

-- 3e. Issue types and priorities.
INSERT INTO "IssueType" ("id", "workspaceId", "name", "icon", "color", "level", "position", "isDefault")
SELECT gen_random_uuid()::text, w."id", t.name, t.icon, t.color, t.level::"IssueTypeLevel", t.position, t.isdefault
FROM "Workspace" w
CROSS JOIN (VALUES
  ('Epic',    'zap',          '#a855f7', 'EPIC',     0, false),
  ('Story',   'bookmark',     '#22c55e', 'STANDARD', 1, false),
  ('Task',    'check-square', '#3b82f6', 'STANDARD', 2, true),
  ('Bug',     'bug',          '#ef4444', 'STANDARD', 3, false),
  ('Subtask', 'list-tree',    '#64748b', 'SUBTASK',  4, false)
) AS t(name, icon, color, level, position, isdefault);

INSERT INTO "Priority" ("id", "workspaceId", "name", "color", "icon", "position", "isDefault")
SELECT gen_random_uuid()::text, w."id", p.name, p.color, p.icon, p.position, p.isdefault
FROM "Workspace" w
CROSS JOIN (VALUES
  ('Urgent', '#ef4444', 'alert-octagon', 0, false),
  ('High',   '#f97316', 'signal-high',   1, false),
  ('Medium', '#eab308', 'signal-medium', 2, true),
  ('Low',    '#94a3b8', 'signal-low',    3, false)
) AS p(name, color, icon, position, isdefault);

-- 3f. Workspace members: ADMIN -> Admin, MEMBER -> Member;
--     the earliest ADMIN of each workspace becomes Owner.
WITH ranked AS (
  SELECT wm."id", wm."workspaceId", wm."role",
         row_number() OVER (PARTITION BY wm."workspaceId"
                            ORDER BY (wm."role" = 'ADMIN') DESC, wm."createdAt", wm."id") AS n
  FROM "WorkspaceMember" wm
)
UPDATE "WorkspaceMember" wm
SET "roleId" = ro."id"
FROM ranked r
JOIN "Role" ro ON ro."workspaceId" = r."workspaceId"
 AND ro."systemKey" = CASE
       WHEN r."role" = 'ADMIN' AND r.n = 1 THEN 'owner'
       WHEN r."role" = 'ADMIN' THEN 'admin'
       ELSE 'member' END
WHERE wm."id" = r."id";

-- 3g. Projects: workflow, lead, key (unique per workspace).
UPDATE "Project" p
SET "workflowId" = wf."id", "leadId" = p."createdById"
FROM "Workflow" wf
WHERE wf."workspaceId" = p."workspaceId" AND wf."isDefault";

WITH words AS (
  SELECT p."id", p."workspaceId", p."createdAt",
         regexp_split_to_array(trim(regexp_replace(upper(p."name"), '[^A-Z0-9]+', ' ', 'g')), ' ') AS w
  FROM "Project" p
), base AS (
  SELECT "id", "workspaceId", "createdAt",
         COALESCE(NULLIF(
           CASE WHEN array_length(w, 1) >= 2
                THEN left(array_to_string(ARRAY(SELECT left(x, 1) FROM unnest(w) AS x), ''), 4)
                ELSE left(w[1], 3) END, ''), 'PRJ') AS k
  FROM words
), numbered AS (
  SELECT "id", k, row_number() OVER (PARTITION BY "workspaceId", k ORDER BY "createdAt", "id") AS n FROM base
)
UPDATE "Project" p
SET "key" = CASE WHEN n.n = 1 THEN n.k ELSE n.k || n.n END
FROM numbered n WHERE n."id" = p."id";

-- 3h. Tasks: number, rank, type, status.
WITH numbered AS (
  SELECT "id", row_number() OVER (PARTITION BY "projectId" ORDER BY "createdAt", "id") AS n
  FROM "Task"
)
UPDATE "Task" t
SET "number" = n.n,
    -- base36-safe rank (digits only for now); fractional keys go between these later.
    "rank"   = lpad(n.n::text, 6, '0')
FROM numbered n WHERE n."id" = t."id";

UPDATE "Task" t
SET "typeId" = it."id"
FROM "Project" p
JOIN "IssueType" it ON it."workspaceId" = p."workspaceId" AND it."name" = 'Task'
WHERE p."id" = t."projectId";

UPDATE "Task" t
SET "statusId" = ws."id",
    "completedAt" = CASE WHEN t."status" = 'DONE' THEN t."updatedAt" END
FROM "Project" p
JOIN "WorkflowStatus" ws ON ws."workflowId" = p."workflowId"
WHERE p."id" = t."projectId"
  AND ws."category" = CASE t."status"
        WHEN 'TODO'        THEN 'TODO'::"StatusCategory"
        WHEN 'IN_PROGRESS' THEN 'IN_PROGRESS'::"StatusCategory"
        WHEN 'IN_REVIEW'   THEN 'REVIEW'::"StatusCategory"
        WHEN 'DONE'        THEN 'DONE'::"StatusCategory" END;

UPDATE "Project" p
SET "issueCounter" = COALESCE((SELECT max(t."number") FROM "Task" t WHERE t."projectId" = p."id"), 0);

-- 3i. Project members: every workspace member joins every project of the
--     workspace with no override role, so today's access stays the same.
INSERT INTO "ProjectMember" ("id", "projectId", "userId", "roleId")
SELECT gen_random_uuid()::text, p."id", wm."userId", NULL
FROM "Project" p
JOIN "WorkspaceMember" wm ON wm."workspaceId" = p."workspaceId";

-- =====================================================================
-- STEP 4: Tighten. Fails loudly if any backfill missed a row.
-- =====================================================================

ALTER TABLE "WorkspaceMember" ALTER COLUMN "roleId" SET NOT NULL;
ALTER TABLE "Project" ALTER COLUMN "key" SET NOT NULL,
                      ALTER COLUMN "workflowId" SET NOT NULL;
ALTER TABLE "Task" ALTER COLUMN "number" SET NOT NULL,
                   ALTER COLUMN "rank" SET NOT NULL,
                   ALTER COLUMN "statusId" SET NOT NULL,
                   ALTER COLUMN "typeId" SET NOT NULL;

ALTER TABLE "WorkspaceMember" DROP COLUMN "role";
ALTER TABLE "Task" DROP COLUMN "status";

-- =====================================================================
-- STEP 5: Old enums and indexes out; new indexes and foreign keys in.
-- =====================================================================

-- DropIndex
DROP INDEX IF EXISTS "Task_projectId_idx";

-- DropIndex
DROP INDEX IF EXISTS "Task_status_idx";

-- DropEnum
DROP TYPE "WorkspaceRole";

-- DropEnum
DROP TYPE "TaskStatus";

-- CreateIndex
CREATE UNIQUE INDEX "Role_workspaceId_name_key" ON "Role"("workspaceId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "Role_workspaceId_systemKey_key" ON "Role"("workspaceId", "systemKey");

-- CreateIndex
CREATE INDEX "ProjectMember_userId_idx" ON "ProjectMember"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "ProjectMember_projectId_userId_key" ON "ProjectMember"("projectId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "Workflow_workspaceId_name_key" ON "Workflow"("workspaceId", "name");

-- CreateIndex
CREATE INDEX "WorkflowStatus_workflowId_position_idx" ON "WorkflowStatus"("workflowId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "WorkflowStatus_workflowId_name_key" ON "WorkflowStatus"("workflowId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "WorkflowTransition_fromStatusId_toStatusId_key" ON "WorkflowTransition"("fromStatusId", "toStatusId");

-- CreateIndex
CREATE UNIQUE INDEX "IssueType_workspaceId_name_key" ON "IssueType"("workspaceId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "Priority_workspaceId_name_key" ON "Priority"("workspaceId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "Label_workspaceId_name_key" ON "Label"("workspaceId", "name");

-- CreateIndex
CREATE INDEX "Milestone_projectId_idx" ON "Milestone"("projectId");

-- CreateIndex
CREATE INDEX "TaskLabel_labelId_idx" ON "TaskLabel"("labelId");

-- CreateIndex
CREATE INDEX "Dependency_blockedId_idx" ON "Dependency"("blockedId");

-- CreateIndex
CREATE UNIQUE INDEX "Dependency_blockerId_blockedId_key" ON "Dependency"("blockerId", "blockedId");

-- CreateIndex
CREATE INDEX "Comment_taskId_createdAt_idx" ON "Comment"("taskId", "createdAt");

-- CreateIndex
CREATE INDEX "Activity_taskId_createdAt_idx" ON "Activity"("taskId", "createdAt");

-- CreateIndex
CREATE INDEX "Activity_projectId_createdAt_idx" ON "Activity"("projectId", "createdAt");

-- CreateIndex
CREATE INDEX "Activity_workspaceId_createdAt_idx" ON "Activity"("workspaceId", "createdAt");

-- CreateIndex
CREATE INDEX "Notification_recipientId_readAt_idx" ON "Notification"("recipientId", "readAt");

-- CreateIndex
CREATE UNIQUE INDEX "Workspace_slug_key" ON "Workspace"("slug");

-- CreateIndex
CREATE INDEX "WorkspaceMember_workspaceId_idx" ON "WorkspaceMember"("workspaceId");

-- CreateIndex
CREATE INDEX "WorkspaceMember_roleId_idx" ON "WorkspaceMember"("roleId");

-- CreateIndex
CREATE UNIQUE INDEX "Project_workspaceId_key_key" ON "Project"("workspaceId", "key");

-- CreateIndex
CREATE INDEX "Task_projectId_rank_idx" ON "Task"("projectId", "rank");

-- CreateIndex
CREATE INDEX "Task_statusId_idx" ON "Task"("statusId");

-- CreateIndex
CREATE INDEX "Task_assigneeId_idx" ON "Task"("assigneeId");

-- CreateIndex
CREATE INDEX "Task_parentId_idx" ON "Task"("parentId");

-- CreateIndex
CREATE INDEX "Task_epicId_idx" ON "Task"("epicId");

-- CreateIndex
CREATE UNIQUE INDEX "Task_projectId_number_key" ON "Task"("projectId", "number");

-- AddForeignKey
ALTER TABLE "UserPreference" ADD CONSTRAINT "UserPreference_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkspaceSetting" ADD CONSTRAINT "WorkspaceSetting_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkspaceMember" ADD CONSTRAINT "WorkspaceMember_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Role"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Role" ADD CONSTRAINT "Role_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RolePermission" ADD CONSTRAINT "RolePermission_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Role"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RolePermission" ADD CONSTRAINT "RolePermission_permissionKey_fkey" FOREIGN KEY ("permissionKey") REFERENCES "Permission"("key") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectMember" ADD CONSTRAINT "ProjectMember_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectMember" ADD CONSTRAINT "ProjectMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectMember" ADD CONSTRAINT "ProjectMember_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Role"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Workflow" ADD CONSTRAINT "Workflow_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowStatus" ADD CONSTRAINT "WorkflowStatus_workflowId_fkey" FOREIGN KEY ("workflowId") REFERENCES "Workflow"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowTransition" ADD CONSTRAINT "WorkflowTransition_workflowId_fkey" FOREIGN KEY ("workflowId") REFERENCES "Workflow"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowTransition" ADD CONSTRAINT "WorkflowTransition_fromStatusId_fkey" FOREIGN KEY ("fromStatusId") REFERENCES "WorkflowStatus"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowTransition" ADD CONSTRAINT "WorkflowTransition_toStatusId_fkey" FOREIGN KEY ("toStatusId") REFERENCES "WorkflowStatus"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IssueType" ADD CONSTRAINT "IssueType_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Priority" ADD CONSTRAINT "Priority_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Label" ADD CONSTRAINT "Label_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Project" ADD CONSTRAINT "Project_workflowId_fkey" FOREIGN KEY ("workflowId") REFERENCES "Workflow"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Project" ADD CONSTRAINT "Project_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectFavorite" ADD CONSTRAINT "ProjectFavorite_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectFavorite" ADD CONSTRAINT "ProjectFavorite_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Milestone" ADD CONSTRAINT "Milestone_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_typeId_fkey" FOREIGN KEY ("typeId") REFERENCES "IssueType"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_statusId_fkey" FOREIGN KEY ("statusId") REFERENCES "WorkflowStatus"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_priorityId_fkey" FOREIGN KEY ("priorityId") REFERENCES "Priority"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_epicId_fkey" FOREIGN KEY ("epicId") REFERENCES "Task"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskLabel" ADD CONSTRAINT "TaskLabel_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskLabel" ADD CONSTRAINT "TaskLabel_labelId_fkey" FOREIGN KEY ("labelId") REFERENCES "Label"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Dependency" ADD CONSTRAINT "Dependency_blockerId_fkey" FOREIGN KEY ("blockerId") REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Dependency" ADD CONSTRAINT "Dependency_blockedId_fkey" FOREIGN KEY ("blockedId") REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Comment" ADD CONSTRAINT "Comment_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Comment" ADD CONSTRAINT "Comment_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Activity" ADD CONSTRAINT "Activity_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Activity" ADD CONSTRAINT "Activity_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Activity" ADD CONSTRAINT "Activity_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Activity" ADD CONSTRAINT "Activity_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "Activity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT;
