# Phase 3: Projects & Issues

Branch: `feat/phase-3-projects-issues`. No database migration: the Phase 1 schema already has every table this phase uses.

| Part | Scope | Status |
|---|---|---|
| A. Projects API + seed | Get, update, archive, favourite; counts in the list; demo seed script | Done |
| B. Issues API | List with filters, get by key, create/update/delete, comments, labels, activity, DB-backed tests | Done |
| C. Projects & Issues screens | Projects page, issues page, new-issue dialog | Done (smoke test pending) |
| D. Issue detail | Drawer, modal, page and split layouts; subtasks, comments, activity | Done (smoke test pending) |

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

## C. Projects & Issues screens

Ported from the prototype's `Projects.tsx`, `Issues.tsx` and `NewIssueDialog.tsx`, and fed by the Phase 3 API and the workspace config.

| File | What it does |
|---|---|
| `features/projects/types/index.ts` | `ProjectSummary`: the richer list shape (key, colour, icon, method, health, workflow, lead, favourite, counts). |
| `features/projects/hooks.ts` | `useCreateProject`; `useToggleFavorite`, which updates the star at once and rolls back on error. |
| `features/issues/` | `Issue`, `IssuePage`, `IssueFilters`, `CreateIssueInput`; `useIssues`, paged and filtered on the server (100 per page); `useCreateIssue`, which refreshes the issue lists and project counts. |
| `screens/common.tsx` | `Page`, `HealthBadge`, `LabelChip`, `IssueRow`, `formatDate`. |
| `screens/projects/ProjectsPage.tsx` | `/projects`. Grid and list views, text filter, favourites first, a star toggle. Progress is done / total issues. Shows health, target date, lead and member count. |
| `screens/projects/NewProjectDialog.tsx` | Name, key (preview `KEY-1`, validated like the API), Scrum or Kanban, colour, icon, description. Opens the new project's board. The sidebar's "Create project" now uses it too. |
| `screens/issues/IssuesPage.tsx` | `/issues`. Tabs per issue type, from config. Search on key or title (debounced). Filter menu: assigned to me, project, priority including "no priority". Removable filter pills. Grouped by workflow status, with Done and Canceled collapsed by default and a "+" per group that opens the dialog with that status. A "Load more" button. |
| `shell/NewIssueDialog.tsx` | Mounted once in the shell. Project picker; type (subtask types excluded, since subtasks are made from the issue detail); status from that project's workflow; priority; assignee; estimate; labels. Defaults come from config. Ctrl/⌘+Enter submits, and "Create more" keeps it open. |
| `shell/shell-context.tsx` | Projects typed as `ProjectSummary`. `openNewIssue(defaults)` and `closeNewIssue()`. |
| `shell/AppShell.tsx` | "New issue" button in the top bar, plus the **C** shortcut (ignored while typing or with a dialog open). A Favorites section in the sidebar. |

**Opening an issue** goes to `/issues/:key`, which is still the placeholder until part D builds the detail layouts.

**Note:** the status groups on the Issues page list every workflow's statuses. With the single default workflow, that's one group per status. Per-project workflows come in Phase 7.

### Verification

- Done: `npx tsc --noEmit -p tsconfig.app.json`, `npx eslint src` and `npm run build --workspace=web` all pass.
- Not yet done: no browser run so far. The checklist below is still to do, on the seeded data (`npm run seed --workspace=api`).

### Smoke test checklist (to do)

1. `/projects`: 2 projects, ATL starred; star MOB, and it moves first and appears under Favorites in the sidebar. Reload: still starred.
2. Switch to list view. "New project" with key `DAT`: you land on `/p/DAT/board`.
3. `/issues`: groups To Do / In Progress / In Review, with Done and Canceled collapsed. The Bug tab shows 3 bugs. Search `atl-8` finds the invoice bug.
4. Filter "Assigned to me" and priority Urgent: pills appear; "Clear all" removes them.
5. Press **C**, create a Bug with labels: a toast offers "Open", the list refreshes, and the project's issue count goes up.

## D. Issue detail

Ported from the prototype's `IssueDetail.tsx` and `IssueBody.tsx`, and fed by the issues API.

### How an issue opens

- `openIssue(key)` in the shell context follows the user's **Open issues as** preference (`UserPreference.issueView`). You change it from the user menu, and the choice is saved in the database.
  - **Drawer** and **Modal** put `?issue=ATL-12` in the URL, so the open issue survives a reload and can be shared. Esc or the close button removes it.
  - **Full page** goes to `/issues/ATL-12`, with a Back button.
  - **Split view** shows the list and the detail side by side on `/issues`, with the selected row highlighted. Elsewhere it falls back to the drawer.
- Links inside the detail (epic, parent, subtasks) swap the panel's content, or navigate when on the full page.

### What the detail shows and edits

Every change is saved straight away through `PATCH /tasks/:id`. Errors from the API, such as a hierarchy rule, appear as a toast.

- **Header:** breadcrumb (project › epic › parent › key), copy link, open full page, a "…" menu with Delete (it asks to confirm, and says how many subtasks will go too), and close.
- **Type** (subtask types are fixed), **status** (the project's workflow) and **title** (click to edit; Enter saves, Esc cancels).
- **Description:** plain text. Blank lines make paragraphs, and `- ` or `1. ` lines make lists. Edit and save with Ctrl/⌘+Enter, or cancel with Esc.
- **Properties:** priority (or none), assignee, reporter, sprint (backlog, or an open sprint of the project), estimate, epic (picks from the project's epics; standard issues only), labels, start and due dates, created and updated.
  - In the modal and full page they sit in a side column; in the drawer and split view, in a compact two-column block.
- **Subtasks** (for standard issues) or **Issues in this epic** (for epics): a progress ring, rows that open each child, and an inline "Add" that creates a subtask, or an issue inside the epic.
- **Activity:** comments and the history in one timeline. History rows become sentences using the workspace config, for example "changed status from To Do to In Review" or "assigned it to Priya".
  - A comment box (Ctrl/⌘+Enter to post).
  - You can edit or delete your own comments; edited comments show "edited".

### Files

- `features/issues/types.ts`: `IssueDetail`, `Comment`, `ActivityRow`, `SprintRow`, `UpdateIssueInput`.
- `features/issues/hooks.ts`: `useIssue(ws, key)`, `useUpdateIssue`, `useDeleteIssue`, `useComments`, `useActivity`, `useSprints`, `useCommentActions`. After a change they refresh the lists, the open details, project counts and the activity feed.
- `shell/issue/IssueBody.tsx`: the shared body (fields, editors, children, activity).
- `shell/issue/IssueDetail.tsx`: `IssueOverlay` (drawer and modal, mounted once in the shell), `IssueFullPage` (route), `IssueSplitPane`, `ISSUE_VIEWS`.
- `shell/shell-context.tsx`: `openIssueKey`, `openIssue`, `closeIssue`.
- `shell/AppShell.tsx`: the overlay, and the "Open issues as" submenu.
- `screens/issues/IssuesPage.tsx`: rows open the issue, the open row is highlighted, split layout.
- `lib/utils.ts`: `timeAgo`.

### Verification

- Done: `npx tsc --noEmit -p tsconfig.app.json`, `npx eslint src` and `npm run build --workspace=web` all pass. The API endpoints the detail uses passed the part B live tests (30/30).
- Not yet done: nothing in part D has been run in a browser. Use the checklist below.

### Smoke test checklist (to do)

1. On `/issues`, click ATL-4: the drawer opens with 2 subtasks, the epic "Self-serve onboarding", and comments. Reload: still open (`?issue=ATL-4`).
2. Change status to In Review, the assignee and a label: each shows in the list behind and adds an activity line.
3. Edit the title (Enter) and the description (Ctrl+Enter). Esc cancels without saving.
4. Add a subtask inline; open it; click its parent in the breadcrumb.
5. Post a comment, edit it ("edited" appears), delete it.
6. User menu › Open issues as › Modal, then Full page, then Split view: each layout opens. Split shows list and detail side by side.
7. Open ATL-1 (the epic): it lists its 3 issues, and "Add" creates one inside the epic.
8. Delete a test issue: confirm, a toast appears, and it leaves the list.
