# Phase 6: Dashboard, reports, timeline and notifications

Branch: `feat/phase-6-dashboard-reports`

| Part | What | Status |
|---|---|---|
| A. Notifications | Created from activity, list/unread/read API, top-bar bell, @-mentions in comments | Done (smoke test pending) |
| B. Email | Invite emails over SMTP, logged to the console when SMTP isn't set | Pending (needs `nodemailer`) |
| C. Dashboard | Stat tiles, my work, active sprints, workload, recent activity | Pending |
| D. Reports | Burndown, velocity, breakdowns per project | Pending |
| E. Timeline | Milestones, dependencies, Gantt chart | Pending |

The `Notification`, `Milestone`, `Dependency` and `Activity` tables already existed, so this phase has no schema change.

## A. Notifications

### Who is notified (`services/notification.service.ts`)

`logActivity` now writes its rows with `createManyAndReturn`, then calls `notifyActivity` in the same transaction. Every action that already records history also notifies.

| Activity | Type | Recipients |
|---|---|---|
| `CREATED` with an assignee | `ASSIGNED` | The assignee |
| `ASSIGNED` (assignee changed) | `ASSIGNED` | The new assignee |
| `STATUS_CHANGED` (issue detail or board/backlog move) | `STATUS_CHANGED` | The reporter and the assignee |
| `COMMENTED` | `MENTION` | People mentioned in the comment |
| `COMMENTED` | `COMMENT` | The assignee, the reporter and earlier commenters. Anyone who also got a `MENTION` for the comment gets only that. |
| `SPRINT_STARTED` | `SPRINT` | Assignees of issues in the sprint |
| `SPRINT_COMPLETED` | `SPRINT` | Assignees of every issue in the sprint before completion, including unfinished issues that moved on. Passed as `audience`. |

Some rules apply to every row:
- Nobody is notified of their own action.
- Only current members of the workspace are notified.
- One notification per person per activity row.

### Mentions

- Comments store a mention as `@[Name](userId)`.
- The web composer shows and inserts `@Name`, and converts to tokens when sending.
- Notification excerpts show `@Name`.
- Editing a comment to add a mention does not notify. Only new comments do.

### Endpoints

| Method | Path | Notes |
|---|---|---|
| GET | `/api/workspaces/:id/notifications?unread=&cursor=&limit=` | Newest first, 30 per page (at most 100). Returns `{ items, nextCursor }`. The server resolves each item: actor, project, `issue { key, title }`, `status` (for status changes), `excerpt` (for comments and mentions, 160 characters, plain text) and `sprint { name }`. |
| GET | `/api/workspaces/:id/notifications/unread-count` | `{ count }` |
| POST | `/api/workspaces/:id/notifications/read-all` | Marks all read in this workspace only. Returns `{ read }`. |
| POST | `/api/notifications/:id/read` | Recipient only. Anyone else gets a 404. Marking an already-read notification again is fine. |

Notifications belong to a person but are listed per workspace, through their activity's workspace.

### Web

- **`features/notifications`:**
  - The unread count polls every 30 s while the tab is visible.
  - The list is an infinite query. It polls only while the popover is open.
  - Read and read-all mutations refresh both.
- **`shell/NotificationBell.tsx`**, in the top bar:
  - The badge shows the unread count, up to 99+.
  - The popover has All and Unread tabs, mark all as read, and load more.
  - Each item shows a sentence such as "Priya moved it to In Review", with the issue key and title, the comment excerpt, project and time, and a dot when unread.
  - Clicking an item marks it read and opens the issue, or for sprint notifications the project's Sprints page.
- **`shell/issue/mentions.tsx`:**
  - `MentionTextarea` suggests people after `@`. Arrow keys move, Enter or Tab picks, Esc closes. The list matches names or the start of an email address.
  - `toStored` and `toEditable` convert between `@Name` and tokens.
  - `CommentText` highlights mentions.
  - Used in the comment composer (suggestions open above it) and in comment editing.

### Tests

- `test/db/notifications.dbtest.ts`, 7 tests:
  - mention parsing;
  - assignment on create and reassign, with no self-notify;
  - status changes from the detail and from a move;
  - mention vs comment recipients, and non-members ignored;
  - sprint start and complete, including moved issues;
  - list details (key, status, excerpt);
  - paging, unread filter, count, read by the recipient only, read-all scoped to one workspace.
- DB suite: 62/62. Unit tests: 15/15.
- Live HTTP against a seeded throwaway database: 12/12.
- Web: `tsc`, `eslint` and `npm run build` pass. Not yet tested in a browser.

### Smoke test checklist (to do)

- As **alex**, assign an ATL issue to diego and comment `@pri…`, choosing Priya from the list.
- As **diego**, the bell shows 1 within 30 s, and clicking the item opens the issue.
- As **priya**, the item is "Alex mentioned you" with the excerpt, and the comment shows a highlighted @Priya.
- Move the issue on the board as diego. Alex, the reporter, gets "moved it to …".
- Start or complete a sprint, and assignees get a sprint notification that opens the Sprints page.
- Mark all as read clears the badge. The Unread tab says "You're all caught up."
