# Phase 1: data model and migration

Branch: `feat/phase-1-data-model`
Tracker: [implementation-phases.html](../phase%201/task-app/implementation-phases.html), Phase 01
Status: migration **applied to the local DB**. The API is updated and passes the end-to-end checks (2026-12-26).

## Goal

Move everything users should be able to configure out of code and into the database:
statuses, issue types, priorities, roles, permissions and preferences. Add the
project-management model the prototype showed (issue keys, subtasks, epics,
sprints, comments, activity, notifications) without losing existing data.

## Design rules

| Rule | Why |
|---|---|
| Configurable values are **rows**, not enums | Users can rename, recolour, reorder and add them without a deploy. |
| Only fixed *behaviour* stays as enums | Code branches on these. Examples: `StatusCategory` (what "done" means for reports), `IssueTypeLevel` (epic / standard / subtask), `PermissionScope`, `SprintStatus`. |
| Permission **keys** are fixed; their assignment to roles is data | Code checks `issue.edit`; which roles have it is configurable. |
| The model stays `Task` in code and `/api/tasks` in the API; the UI says "issue" | No rename churn in existing code. |
| Issue key = `Project.key` + `-` + `Task.number` | `number` comes from `Project.issueCounter`, incremented inside the create transaction. |
| Ordering uses a string `rank` | Fractional ranks let a card move without renumbering its column. Use only `0-9a-z` so ordering is the same in every collation. |
| Project role overrides workspace role | `ProjectMember.roleId` set → use it; null → fall back to `WorkspaceMember.roleId`. |
| Empty transition list = any move allowed | `WorkflowTransition` rows only restrict moves once someone adds them. |

## Tables

**Configuration, per workspace:**
`Role`, `RolePermission`, `Workflow`, `WorkflowStatus`, `WorkflowTransition`,
`IssueType`, `Priority`, `Label`, `WorkspaceSetting`.

**Global:**
`Permission` (the catalogue of keys).

**People:**
`User` (+ title, avatarColor, timezone), `UserPreference` (theme, issue view,
sidebar, last workspace/project), `WorkspaceMember` (+ roleId, capacity),
`ProjectMember`, `ProjectFavorite`.

**Work:**
`Project` (+ key, color, icon, method, health, dates, issueCounter, workflowId, leadId, archivedAt),
`Sprint` (+ committedPoints, completedAt), `Milestone`,
`Task` (+ number, type, status, priority, assignee, parent, epic, estimate, rank, dates),
`TaskLabel`, `Dependency`.

**History:**
`Comment`, `Activity`, `Notification`.

**Removed:**
enums `TaskStatus` and `WorkspaceRole`; columns `Task.status` and `WorkspaceMember.role`.

Full definitions: [apps/api/prisma/schema.prisma](../../apps/api/prisma/schema.prisma).

## Migration

File: [apps/api/prisma/migrations/20261226120000_phase1_data_model/migration.sql](../../apps/api/prisma/migrations/20261226120000_phase1_data_model/migration.sql)

It started as Prisma's generated diff and was then edited by hand so it keeps
existing data. The whole file runs in one transaction (`BEGIN … COMMIT`), so it
applies completely or not at all.

1. **Create** the new enums and tables.
2. **Add columns.** Every column that will become NOT NULL (`roleId`, `key`,
   `workflowId`, `number`, `rank`, `statusId`, `typeId`) is added as nullable first.
3. **Backfill** using the rules below.
4. **Tighten.** Set NOT NULL (this fails loudly if any row was missed), then drop
   `Task.status` and `WorkspaceMember.role`.
5. **Clean up.** Drop the old enums and indexes; create the new indexes and foreign keys.

### Data mapping rules

**Permissions.** The 10 keys are inserted once, globally:
- Workspace scope: `project.create`, `member.invite`, `member.manage`, `workflow.edit`, `settings.billing`.
- Project scope: `project.delete`, `issue.create`, `issue.edit`, `issue.delete`, `sprint.manage`.

**Every workspace gets:**
- **Roles.** These are built in, each with a `systemKey`:
  - Owner: all 10 permissions.
  - Admin: all except `settings.billing`.
  - Member: `member.invite`, `issue.create`, `issue.edit`, `sprint.manage`.
  - Viewer: none.
- **Workflow.** One default workflow, "Software development". Its statuses:

  | Status | Category | Order |
  |---|---|---|
  | Backlog | BACKLOG | 0 |
  | To Do | TODO | 1 (initial status) |
  | In Progress | IN_PROGRESS | 2 |
  | In Review | REVIEW | 3 |
  | Done | DONE | 4 |
  | Canceled | CANCELED | 5 |

  No transitions are created.
- **Issue types:** Epic (EPIC), Story, Task (the default), Bug, and Subtask (SUBTASK).
- **Priorities:** Urgent, High, Medium (the default), Low.
- **Settings:** a `WorkspaceSetting` row with the defaults: 14-day sprints, weeks starting Monday, UTC.
- **Slug:** the name lowercased, with each run of non-alphanumeric characters turned into `-`. Duplicates get `-2`, `-3` and so on, in order of creation.

**Members.**
- `ADMIN` becomes Admin and `MEMBER` becomes Member.
- The earliest ADMIN in each workspace becomes Owner instead.
- Capacity defaults to 10.

**Projects.**
- `workflowId` is set to the workspace's default workflow.
- `leadId` is set to `createdById`.
- **Key:**
  - If the name has 2 or more words, use the initials, up to 4 letters ("CRM System" → `CS`).
  - Otherwise use the first 3 letters ("Platform" → `PLA`).
  - If the name has no letters or digits, use `PRJ`.
  - If a key is already taken in the workspace, add a number (`MA`, `MA2`).
- `issueCounter` is set to the highest task number in the project.

**Tasks.**
- `number` is the position in the project, ordered by `createdAt`.
- `rank` is that number zero-padded to 6 digits (`000001`).
- `typeId` is Task.
- `priorityId` is null.
- **Status:**

  | Old status | New status |
  |---|---|
  | TODO | To Do |
  | IN_PROGRESS | In Progress |
  | IN_REVIEW | In Review |
  | DONE | Done (`completedAt` set to `updatedAt`) |

**Project members.** Every workspace member is added to every project in that workspace with `roleId = null`. Access is the same as before the migration.

### Test results (copy of the local DB, 2026-12-26)

**Run 1: copy of the real data.** The copy was created with `CREATE DATABASE sprintiq_migtest TEMPLATE sprintiq` and migrated with `prisma migrate deploy`.

- Row counts were unchanged: User 3, Workspace 1, WorkspaceMember 1, Project 1, Sprint 0, Task 1.
- New rows: Permission 10, Role 4, RolePermission 23, Workflow 1, WorkflowStatus 6, IssueType 5, Priority 4, WorkspaceSetting 1, ProjectMember 1.
- The data mapped as expected:
  - "CRM System" got key `CS`.
  - The task became `CS-1`, status To Do, type Task.
  - The only ADMIN became Owner.
  - The workspace slug is `technova-solutions`.
- `prisma migrate diff` (DB → schema) was empty, so there is no drift.

**Run 2: edge cases.** Synthetic rows were added to a fresh copy before migrating:
- all 4 old statuses;
- a MEMBER plus two ADMINs;
- project names that collide, plus one with no letters;
- a second workspace with the same name.

Results, all correct:
- Every status mapped to the right category, and only DONE tasks got `completedAt`.
- The earliest ADMIN became Owner, the other ADMIN became Admin, and the MEMBER became Member.
- The keys came out as `MA`, `MA2`, `PLA` and `PRJ`.
- The slug collision became `technova-solutions-2`.
- Project members: 12 (3 users × 4 projects).

The test database was dropped afterwards.

**Issues found while testing (fixed):**
- `DROP INDEX "Task_status_idx"` failed because dropping the column had already removed the index. It now uses `DROP INDEX IF EXISTS`.
- Prisma does not wrap a migration in a transaction, so the failed run left the copy half-migrated. The file now has an explicit `BEGIN … COMMIT`.

### Applying to the real database

**Applied on 2026-12-26.** What was done:

- Backup: `d:/Sajeed Syed/personal/SprintIQ-backups/sprintiq-before-phase1-20261226-123922.dump`. It is kept outside the repo and holds 7 tables of data.
- `prisma migrate deploy` applied the migration, then `prisma generate` was run.
- Checks after applying:
  - No drift between the DB and the schema.
  - Row counts were unchanged (User 3, Workspace 1, WorkspaceMember 1, Project 1, Task 1).
  - The task is `CS-1`, status To Do.
  - Both migrations are recorded as finished.

**Gotcha: point Prisma at the right `.env`.** `prisma.config.ts` loads the root `.env` first. That file points at the Docker host `postgres:5432`, so from a Windows shell Prisma can't reach the DB (error P1001). For the local DB, export the URL from `apps/api/.env` first:

```bash
cd apps/api
export DATABASE_URL="$(grep -m1 '^DATABASE_URL' .env | cut -d= -f2- | tr -d '"')"
npx prisma migrate deploy
```

General steps, for other environments:

```bash
# 1. Backup first
pg_dump -Fc -d sprintiq -f sprintiq-before-phase1.dump

# 2. Apply
cd apps/api && npx prisma migrate deploy && npx prisma generate
```

Rollback: restore the dump with `pg_restore -c -d sprintiq sprintiq-before-phase1.dump`.
No down-migration is written, because the old enum columns cannot be rebuilt
safely once custom statuses exist.

## API changes

### New files

| File | What it does |
|---|---|
| `src/services/bootstrap.defaults.ts` | The default permissions, roles, statuses, issue types and priorities. These are the same values the migration's backfill uses. |
| `src/services/bootstrap.service.ts` | `bootstrapWorkspace(tx, workspaceId)` creates a workspace's whole default configuration inside the transaction that creates the workspace. `ensurePermissions(tx)` upserts the permission catalogue. |
| `src/services/lookup.service.ts` | Every read of workspace configuration goes through this file: initial status, status for a category, default workflow, default issue type, system role. The Redis cache will be added here. |
| `src/lib/naming.ts` | `slugify`, `projectKeyBase` and `firstFree`, the same naming rules as the migration. |
| `src/lib/rank.ts` | `rankBetween(before, after)` and `rankAfter(last)`: fractional ranks over `0-9a-z` that never end in `0`. |

### Changed services

**`createWorkspace`**
- Gives the workspace a unique slug.
- Runs the bootstrap.
- Adds the creator as **Owner**.

**`inviteUserToWorkspace`**
- Adds the user with the **Member** role.
- Adds them to every existing project in the workspace.

**`getUserWorkspaces`**
- Returns `slug`, `roleId` and `roleName`.

**`createProject`**
- Generates a unique key and uses the workspace's default workflow.
- Sets the lead to the creator.
- Adds every workspace member as a project member.
- If two projects get the same key at the same moment, it returns 409.
- Archived projects are hidden from the list.

**`createTask`**
- Runs in one transaction that increments `issueCounter`. That locks the project row, so issue numbers never collide.
- Uses the workflow's initial status and the default issue type.
- Gives the task a rank after the current last one.

**`updateTask`**
- Accepts `statusId` (new) or `status` (legacy name). If both are sent, `statusId` wins.
- A `statusId` from another workflow is rejected with 400.
- Moving into a DONE-category status sets `completedAt`; moving out clears it.

**`getProjectBoard`**
- Orders tasks by `rank`.

### Compatibility layer (temporary)

The current web app still uses the old values, so the API translates them until the UI switches over in Phases 3 and 4.

**Task status.** Every task response has:
- `status`: the legacy name, derived from the status's category;
- `statusId`, `statusName`, `statusCategory`, `statusColor`;
- `key` (for example `CS-1`).

| Category | Legacy `status` |
|---|---|
| BACKLOG, TODO | TODO |
| IN_PROGRESS | IN_PROGRESS |
| REVIEW | IN_REVIEW |
| DONE, CANCELED | DONE |

The board response keeps its four legacy keys. A legacy status sent in an update maps to the first status of that category in the workflow.

**Workspace role.** `role` stays `ADMIN` or `MEMBER`:
- Owner and Admin map to `ADMIN`.
- Every other role, custom roles included, maps to `MEMBER`.
- Responses also include `roleId` and `roleName`.

**Shared types.** `packages/shared-types` only gained optional fields: `key`, `statusId` and the other new status fields, `roleId`, `roleName`. Nothing was removed, so the web app compiles unchanged.

### Verification (2026-12-26)

- `tsc --noEmit` passes for `apps/api` and `apps/web`.
- **End-to-end test: 21 of 21 checks pass.** It ran against a throwaway copy of the DB (`sprintiq_apitest`, dropped afterwards), with the API on port 3999. It covered:
  - register and login;
  - workspace creation, including the slug collision (`technova-solutions-2`) and the creator becoming Owner;
  - project keys `AWA` and `AWA2`;
  - task keys `AWA-1` and `AWA-2`, with ranks in order;
  - legacy status moves, and `completedAt` being set and cleared;
  - a foreign `statusId` being rejected;
  - the board's shape and order;
  - a non-member getting 403, then being invited as Member and opening the board;
  - creating a sprint and assigning a task to it.
- **Rank stress test.** 20,000 random inserts between the migrated `000001…` ranks kept the order, used only valid characters, never ended in `0`, and reached at most 12 characters.
- **Known limit.** Inserting at the very top again and again grows the rank by about 1 character per 5 inserts (1,000 such inserts reach 201 characters). This is fine for now; add rebalancing in Phase 4 (drag and drop).

## Remaining Phase 1 work

- [x] Schema
- [x] Migration (schema and data), tested on a copy
- [x] Apply to the local DB (backup taken first)
- [x] Workspace bootstrap service
- [x] Update existing services and endpoints (with the compatibility layer above)
- [ ] Redis lookup cache for statuses, types, priorities and roles: **deferred to Phase 5**
- [ ] Seed script with the prototype's demo data: **deferred to Phase 3**
- [x] Vitest with unit tests for the pure helpers: `apps/api/test/helpers.test.ts`, 12 tests (rank, naming, legacy status mapping). Run with `npm test --workspace=api`. DB-backed tests are deferred to Phase 3.
- [ ] Smoke test the current web app

## Changelog

- **2026-12-26:**
  - Schema written and approved.
  - Migration written.
  - Tested on two copies of the DB (real data and edge cases).
  - Fixed the index drop and made the migration atomic.
- **2026-12-26:** Backed up the local DB and applied the migration. Verified there is no drift and no data was lost.
- **2026-12-26:**
  - Added the bootstrap and lookup services and the naming and rank helpers.
  - Updated the workspace, project and task services.
  - Added optional shared types.
  - End-to-end test: 21 of 21 pass.
- **2026-12-26:** Added Vitest and 12 helper tests (all pass). Deferred the Redis cache to Phase 5 and the seed script to Phase 3.
