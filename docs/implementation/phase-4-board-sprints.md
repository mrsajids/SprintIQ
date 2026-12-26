# Phase 4: Board, Backlog & Sprints

Branch: `feat/phase-4-board-sprints`. No database migration: the Phase 1 schema already has the fields this phase uses (ranks, `wipLimit`, `WorkflowTransition`, sprint status and dates, `committedPoints`).

**Decisions:** drag and drop uses **@dnd-kit**, for mouse, touch and keyboard. The old pages (classic home and board) are **deleted** in part E.

| Part | Scope | Status |
|---|---|---|
| A. Move API | Status + rank + sprint in one move; transitions; WIP warnings; rank rebalancing | Done |
| B. Sprints API | Create, edit, delete, start, complete; list with counts and points | Pending |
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
