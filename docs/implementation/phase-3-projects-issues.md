# Phase 3: Projects & Issues

Branch: `feat/phase-3-projects-issues`. No database migration: the Phase 1 schema already has every table this phase uses.

| Part | Scope | Status |
|---|---|---|
| A. Projects API + seed | Get, update, archive, favourite; counts in the list; demo seed script | Done |
| B. Issues API | List with filters, get by key, create/update/delete, comments, labels, activity, DB-backed tests | Done |
| C. Projects & Issues screens | Projects page, issues page, new-issue dialog | Pending |
| D. Issue detail | Drawer, modal, page and split layouts; subtasks, comments, activity | Pending |

**Permissions:** any workspace member may read and change projects and issues in Phase 3. Role-based checks come in Phase 5.

## A. Projects API + seed

### Endpoints

| Method | Path | Notes |
|---|---|---|
| GET | `/api/workspaces/:id/projects` | Now includes `lead {id,name}`, `isFavorite` (for the caller), `issueCount`, `doneCount` (done + canceled) and `memberCount`. Archived projects are hidden unless you pass `?archived=true`. |
| POST | `/api/projects` | New optional fields: `key` (else generated from the name), `color`, `icon`, `method`. |
| GET | `/api/projects/:id` | One project, same shape as a list item. |
| PATCH | `/api/projects/:id` | Any of: `name`, `description`, `key`, `color`, `icon`, `method`, `health`, `leadId`, `startDate`, `targetDate`, `archived` (true/false sets or clears `archivedAt`). |
| PUT | `/api/projects/:id/favorite` | Favourite for the caller. Calling it twice is harmless. |
| DELETE | `/api/projects/:id/favorite` | Unfavourite. |

### Validation

- `key`: 2-10 letters or digits, starts with a letter, upper-cased on input. A key already used in the workspace returns 409.
- `color`: a `#rrggbb` hex value.
- `leadId`: must be a workspace member (400 otherwise).
- An empty PATCH body returns 400.

Renaming a project's key renames all its issue keys at once, because keys are built from the project key and the issue number rather than stored.

### Files

- `schemas/project.schemas.ts`: `createProjectSchema` (new optional fields), `updateProjectSchema`.
- `services/project.service.ts`: `getWorkspaceProjects(userId, workspaceId, includeArchived)`, `getProject`, `updateProject`, `setFavorite`; the shared `toProjectDto`.
- `controllers/project.controller.ts`, `routes/project.routes.ts`: four new routes.

### Seed script

`npm run seed --workspace=api` loads demo data (`apps/api/prisma/seed.ts`). It sits outside `src`, so it is not part of the build.

- **What it creates:**
  - 4 users: Alex (owner), Priya (admin), Diego (member) and Mei (viewer).
  - The "Acme Demo" workspace, created through `createWorkspace`, so it gets the normal statuses, types, priorities and roles.
  - 4 labels.
  - 2 projects, ATL and MOB, created through `createProject`. Each has an active and a planned sprint.
  - 16 issues: an epic with stories, subtasks, bugs and backlog items, spread across all statuses.
  - Comments, CREATED and COMMENTED activity entries, and a favourite project.
- **Login:** `alex@demo.sprintiq.dev`, password `Password123!`. Every demo user has that password.
- **Safe to re-run:** if the demo owner already exists, it writes nothing. It prints the target database first.
- **Issue numbering:** it sets each project's `issueCounter`, so the next issue created through the API gets the next number (ATL-13).
- **Local database:** `prisma.config.ts` reads the root `.env` (docker host). For the local database, export `DATABASE_URL` from `apps/api/.env` before running it.

### Verification

- `npx tsc --noEmit` (api): ok. `npm test --workspace=api`: 12/12 passed.
- Throwaway database `sprintiq_seedtest`, created empty, then `migrate deploy`, then the seed run twice. The second run correctly wrote nothing.
- Live API on port 3999: **23/23 checks passed**:
  - counts and favourite flag in the list;
  - get one project;
  - updating key, colour, health, dates and lead;
  - duplicate key 409; bad key, bad colour, empty body and bad lead 400;
  - favourites are per user, and favouriting twice is harmless;
  - an archived project is hidden, and listed with `?archived=true`;
  - create with a key, and create with an auto key;
  - non-member 403, missing project 404, no token 401;
  - the next issue key after the seed is ATL-13.
- Test server stopped and test database dropped.

## B. Issues API

### Endpoints

| Method | Path | Notes |
|---|---|---|
| GET | `/api/workspaces/:id/issues` | Filtered, paginated list (see below). Returns `{ items, total, nextCursor }`. |
| GET | `/api/workspaces/:id/issues/:key` | One issue by key, e.g. `ATL-12` (any case). |
| POST | `/api/projects/:id/tasks` | Create. Extended: `typeId`, `statusId`, `priorityId`, `assigneeId`, `sprintId`, `parentId`, `epicId`, `estimate`, `startDate`, `dueDate`, `labelIds`. |
| GET | `/api/tasks/:id` | One issue by id. |
| PATCH | `/api/tasks/:id` | Any field above. `labelIds` replaces the whole set. The legacy `status` name still works. |
| DELETE | `/api/tasks/:id` | 204. Deletes its subtasks too. Issues in a deleted epic just leave the epic. |
| GET / POST | `/api/tasks/:id/comments` | List oldest first; add one (`{ body }`). |
| PATCH / DELETE | `/api/comments/:id` | Author only for now; edit sets `editedAt`. |
| GET | `/api/tasks/:id/activity` | Newest first, with actor. |
| GET / POST | `/api/workspaces/:id/labels` | List; create `{ name, color }` (a duplicate name returns 409). |
| DELETE | `/api/labels/:id` | Removes it from every issue too. |

### Filters

All filters are query parameters. List values are comma-separated.

- `projectId`, `typeId`, `statusId`, `labelId`.
- `statusCategory`: e.g. `todo,in_progress`, any case.
- `priorityId`: `none` matches issues with no priority.
- `assigneeId`: `me` is the caller, `none` matches unassigned issues.
- `sprintId`: `none` matches the backlog.
- `parentId`, `epicId`.
- `subtasks=false`: top-level issues only.
- `q`: text in the title, an issue key (`atl-3`) or a bare number.
- Paging: `cursor` and `limit` (1-200, default 50). Results are ordered by rank.
- Archived projects' issues are never listed.

### Issue shape

- **Scalar fields:** every task column, plus `key`.
- **Related objects:** `type`, `priority`, `assignee`, `labels[]`.
- **Hierarchy:** `parent` and `epic`, each `{ id, number, title, key }`.
- **Counts:** `subtaskCount`, `commentCount`.
- **Compatibility fields** for the classic web app: `status` (legacy name), `statusName`, `statusCategory`, `statusColor`.
- **Detail only** (by id or key): `createdBy`, `sprint`, `subtasks[]`, `children[]` (the issues in an epic).

### Rules

- **Numbering:** an issue's number comes from `issueCounter`, incremented inside the create transaction. That locks the project row, so numbers never collide.
- **Defaults on create:** the workspace's default type (Task), the workflow's initial status, and the default priority (Medium). Send `priorityId: null` for no priority.
- **Every id must belong to the issue's workspace or project** (400 otherwise):
  - the type, priority and labels belong to the workspace;
  - the status belongs to the project's workflow;
  - the assignee is a workspace member;
  - the sprint, parent and epic are in the same project.
- **Hierarchy:**
  - A subtask-level type needs a parent, and only subtasks may have one.
  - Subtasks can't have subtasks or an epic of their own.
  - Epics can't sit inside an epic.
  - The epic link must point to an epic-level issue.
  - An issue with subtasks can't become a subtask.
  - An epic that holds issues can't change to another type.
- **Activity:** one row per changed field, in the same transaction; unchanged values are skipped.
  - Actions: `STATUS_CHANGED`, `ASSIGNED`, `MOVED_TO_SPRINT`; every other field is `UPDATED` with its field name.
  - Ids are stored as they are; the web app turns them into names using the workspace config.
  - Labels are stored as names. For descriptions, only the fact of a change is recorded, not the text.
  - Creating an issue writes `CREATED`, a comment writes `COMMENTED`, and a delete writes a project-level `DELETED` row holding the old key and title.

### Files

- `schemas/task.schemas.ts`: create, update, list query, comment and label schemas.
- `services/task.service.ts`: rewritten. Issue shape, `checkRefs` and `checkHierarchy`, create, get (by id or key), list, update with activity, delete, and the legacy board.
- `services/activity.service.ts`: `logActivity` and `listTaskActivity`.
- `services/comment.service.ts`: comments, activity read, labels.
- `controllers/task.controller.ts`, `routes/task.routes.ts`, `routes/comment.routes.ts` (comments and labels by id), `routes/workspace.routes.ts`, `index.ts`.

### Database tests

Run them with `npm run test:db --workspace=api`, which uses `vitest.db.config.ts`, `test/db/setup.ts` and `test/db/issues.dbtest.ts`.

- It creates `sprintiq_vitest` on the server named in `apps/api/.env`, applies the migrations, runs the tests and drops the database.
- Plain `npm test` stays database-free.
- **12 tests:**
  - 25 concurrent creates get the numbers 1-25, with no gaps and unique ranks;
  - creation defaults;
  - each filter: project, type, priority including none, assignee me/none, label, text and key search, status category;
  - cursor paging with no repeats;
  - isolation between workspaces;
  - the hierarchy rules;
  - one activity row per changed field;
  - ids from another workspace are rejected;
  - delete removes subtasks and logs at project level.
- These tests caught a bug before release: `logActivity` was passing an extra field to Prisma. It's fixed.

### Verification

- API `tsc`: ok. `npm test`: 12/12. `npm run test:db`: 12/12.
- Live HTTP test on a seeded throwaway database: 30/30 checks passed:
  - every route above, each filter and the validation errors;
  - comment ownership (403 when editing someone else's comment);
  - legacy `status` updates and the legacy board still work;
  - delete returns 204 and then 404.
- Web `tsc` still passes (the classic app is unaffected). Test server stopped; no test databases left.
