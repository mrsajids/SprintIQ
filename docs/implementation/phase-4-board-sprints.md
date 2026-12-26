# Phase 4: Board, Backlog & Sprints

Branch: `feat/phase-4-board-sprints`. No database migration: the Phase 1 schema already has the fields this phase uses (ranks, `wipLimit`, `WorkflowTransition`, sprint status and dates, `committedPoints`).

**Decisions:** drag and drop uses **@dnd-kit**, for mouse, touch and keyboard. The old pages (classic home and board) are **deleted** in part E.

| Part | Scope | Status |
|---|---|---|
| A. Move API | Status + rank + sprint in one move; transitions; WIP warnings; rank rebalancing | Done |
| B. Sprints API | Create, edit, delete, start, complete; list with counts and points | Done |
| C. Board screen | Columns per status, drag and drop, WIP, filters, quick add | Pending |
| D. Backlog & Sprints screens | Sprint sections + backlog with drag; start/complete dialogs; sprint cards | Pending |
| E. Remove the old app | Delete classic pages; `/app` redirects to `/dashboard` | Pending |

## A. Move API

### `PATCH /api/tasks/:id/move`

The body can hold any of these (at least one is required):

| Field | Meaning |
|---|---|
| `statusId` | New status, from the project's workflow. |
| `sprintId` | A sprint of the same project, or `null` for the backlog. |
| `beforeId`, `afterId` | The issues that should end up directly above and below. `null` means the top or bottom of the list. Omit both to keep the position. |

Response: `{ issue, warnings, rebalanced }`.

### Rules

- **One transaction, one project at a time.** The project row is locked (`SELECT … FOR UPDATE`), so concurrent moves in a project run one after another and read current neighbours.
- **Position:** the new rank sits between the two neighbours' ranks.
  - If the neighbours are out of order (another move already changed the list), it returns **409** "The list changed…", and the client reloads.
  - Neighbours must be in the same project, and an issue can't be its own neighbour.
- **Allowed moves:** if the current status has any `WorkflowTransition` rows, the target must be one of them, otherwise **400**. A status with no rows allows any move. This matches the schema comment in Phase 1.
- **Column limits:** a move is never blocked. If the target column now holds more top-level issues than its `wipLimit`, `warnings` gets `{ type: "WIP_LIMIT", statusId, statusName, limit, count }`. The count covers the same sprint, or the whole project for issues outside a sprint.
- **Sprint:**
  - Epics can't go into a sprint.
  - Subtasks follow their parent: moving a parent moves its subtasks, and moving a subtask on its own returns 400.
  - Completed sprints and other projects' sprints are refused.
- **Done:** moving into a DONE-category status sets `completedAt`; moving out clears it.
- **History:** a status change logs `STATUS_CHANGED`, a sprint change logs `MOVED_TO_SPRINT`. A change of position alone is not logged.

### Rank rebalancing (deferred from Phase 1)

- `lib/rank.ts` adds `evenRanks(n)`: n equal-length, evenly spaced ranks, each ending in "i". They are sorted, unique and never end in "0". It also adds `MAX_RANK_LENGTH = 24`.
- When a move produces a rank longer than 24 characters, the same transaction rewrites every rank in the project, keeping the order. It runs as one parameterised `UPDATE … FROM (VALUES …)` per 1000 rows, and doesn't touch `updatedAt`. The response then has `rebalanced: true`.

### Files

- `lib/rank.ts`: `evenRanks`, `MAX_RANK_LENGTH`.
- `schemas/task.schemas.ts`: `moveTaskSchema`.
- `services/move.service.ts`: `moveTask`, `rebalanceRanks`.
- `services/task.service.ts`: `issueInclude` and `toIssueDto` are now exported for reuse.
- `controllers/task.controller.ts` (`move`) and `routes/task.routes.ts`.

### Verification

- API `tsc`: ok.
- `npm test`: **15/15**, including 3 new `evenRanks` tests: order, uniqueness, equal length, no trailing 0, room to insert between neighbours and at the ends, and n = 0.
- `npm run test:db`: **21/21**. The 9 new tests in `test/db/move.dbtest.ts` cover:
  - reorder, move to top and move to bottom;
  - stale, self and foreign neighbours are rejected;
  - rebalancing triggers and keeps the order, with every rank within the length limit afterwards;
  - status change sets `completedAt` and is logged;
  - transition rules are enforced, and a status with no rules allows any move;
  - the WIP warning appears without blocking the move;
  - subtasks follow their parent into a sprint and back, and a subtask can't move alone;
  - epics, completed sprints and other projects' sprints are refused;
  - 10 concurrent moves in one project all succeed.
- Live HTTP test on a seeded throwaway database: **6/6**. A move returns the new status, a rank above its neighbour and a `warnings` array; empty body 400, bad id 400, no token 401, missing issue 404; the move is logged in activity.

## B. Sprints API

### Endpoints

| Method | Path | Notes |
|---|---|---|
| GET | `/api/projects/:id/sprints` | Active first, then planned (soonest first), then completed (latest first). Each has `issueCount`, `doneCount`, `points` and `donePoints`. These count top-level issues only (subtasks follow their parent), with done meaning DONE or CANCELED. |
| POST | `/api/projects/:id/sprints` | Everything is optional. `name` defaults to `KEY Sprint N`. `startDate` defaults to the day after the latest open sprint ends, or today. `endDate` defaults to start + the workspace's `defaultSprintDays`. |
| PATCH | `/api/sprints/:id` | `name`, `goal`, `startDate`, `endDate`. Sending `status` returns 400: use start and complete instead. |
| DELETE | `/api/sprints/:id` | Planned sprints only. Their issues go to the backlog. Returns `{ deleted, movedToBacklog }`. |
| POST | `/api/sprints/:id/start` | Optional `startDate`, `endDate`, `goal`. PLANNED becomes ACTIVE. |
| POST | `/api/sprints/:id/complete` | `moveTo`: `"backlog"` (default), `"next"`, or a planned sprint's id. ACTIVE becomes COMPLETED. Returns `{ sprint, moved, movedTo }`. |

### Rules

- **One active sprint per project.** Starting or creating an active sprint while another is active returns **409** naming it. Start, complete and create lock the project row, so two at once can't both win.
- **Start:**
  - Dates come from the request, else the stored dates, else today plus the sprint length.
  - `committedPoints` records the sum of top-level estimates at that moment, for velocity in Phase 6.
  - Logs `SPRINT_STARTED` at project level.
- **Complete:**
  - Unfinished top-level issues move together with their subtasks; done issues stay in the sprint for reports.
  - `"next"` uses the earliest planned sprint, or creates `KEY Sprint N` if there is none.
  - A given sprint must be a planned sprint of the same project.
  - Sets `completedAt`, logs `SPRINT_COMPLETED` at project level, and logs `MOVED_TO_SPRINT` on each moved issue.
- **Dates:** the end can't be before the start. An active sprint must keep both dates. A completed sprint's dates are fixed.
- **Classic web app:** creating with `status: "ACTIVE"` still works, under the same one-active rule, until part E removes the classic pages.

### Files

- `schemas/sprint.schemas.ts`: create (all optional), update (no status), start, complete.
- `services/sprint.service.ts`: rewritten. List with stats, create with defaults, update, delete, start, complete.
- `controllers/sprint.controller.ts` and `routes/sprint.routes.ts`: delete, start and complete routes added.

### Verification

- API `tsc`: ok. `npm test`: 15/15. Web `tsc` still passes.
- `npm run test:db`: **30/30**. The 9 new tests in `test/db/sprint.dbtest.ts` cover:
  - default names and dates, using the workspace's sprint length (set to 10 days in the test);
  - list order and stats, with subtasks excluded;
  - start records committed points, and the one-active rule;
  - creating an active sprint as the classic app does;
  - complete to the backlog, with subtasks following and done issues staying;
  - complete to "next", both creating a sprint and using an existing one;
  - complete to a chosen sprint, which must be in the same project;
  - only planned sprints can be deleted, and their issues go to the backlog;
  - date rules on update.
- Live HTTP test on a seeded throwaway database: 11 of 12 checks passed. The one failure was a wrong expected count in my test script (the seeded active sprint has 5 top-level issues, not 6); the API's numbers were checked afterwards and are right. The checks covered:
  - list order;
  - create with defaults (ATL Sprint 3);
  - PATCH status 400, and update goal;
  - start while another is active 409;
  - complete to the next sprint, then start it;
  - delete planned, and delete active 400;
  - bad `moveTo` 400, missing sprint 404, no token 401.
- Test server stopped; no test databases left.
