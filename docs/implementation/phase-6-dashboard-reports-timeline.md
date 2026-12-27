# Phase 6: Dashboard, reports, timeline and notifications

Branch: `feat/phase-6-dashboard-reports`

| Part | What | Status |
|---|---|---|
| A. Notifications | Created from activity, list/unread/read API, top-bar bell, @-mentions in comments | Done (smoke test pending) |
| B. Email | Invite emails over SMTP, logged to the console when SMTP isn't set | Skipped for now (copy-link invites keep working) |
| C. Dashboard | Stat tiles, my work, active sprints, workload, recent activity | Done |
| D. Reports | Burndown, velocity, breakdowns per project | Done (smoke test pending) |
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

## C. Dashboard

### API

`GET /api/workspaces/:id/dashboard` (any member), in `services/dashboard.service.ts`, returns `{ stats, activeSprints, activity }`.

- **stats** count issues in projects that aren't archived, leaving out epics:
  - `open`: not done or canceled;
  - `inProgress`: In progress or Review;
  - `overdue`: open with a due date before today;
  - `doneLast7` and `donePrev7`: by `completedAt`.
- **activeSprints** lists the active sprint of every active project, with counts, points (top-level issues, as on the board), dates and the project. It reuses `withStats` from the sprint service.
- **activity** holds the latest 20 rows of `CREATED`, `STATUS_CHANGED`, `ASSIGNED`, `COMMENTED`, `SPRINT_STARTED`, `SPRINT_COMPLETED` and `DELETED`. Field-by-field edits and sprint moves are left out so they don't drown the feed. The server resolves status, assignee and sprint names, comment excerpts (mentions as `@Name`), and the key and title of deleted issues.

"My work" uses the issues endpoint (`assigneeId=me`, open categories), and workload uses the members endpoint. Neither needed new code.

### Screen (`screens/dashboard/DashboardPage.tsx`, `/dashboard`)

It follows the chart guidelines: the numbers are stat tiles and the ratios are meters, so there are no chart types or categorical colours to validate.

- **Stat tiles:** Open issues (with how many are yours), In progress, Overdue (with how many are yours, and a warning icon), and Done in the last 7 days. The Done tile shows the change against the 7 days before, in green for up and red for down, with an arrow.
- **My work:** your open issues, soonest due first, as issue rows (up to 12, then a link to Issues).
- **Recent activity:** a sentence per event, such as "Priya moved ATL-3 to In Review", with comment excerpts. Clicking opens the issue.
- **Active sprints:** a meter list with sprint name, days left (red when overdue), done against total points, and a tooltip with counts. Each row links to the board.
- **Team workload:** a meter list of open points against capacity, sorted by load.
  - The fill colour shows severity: accent below 80%, warning from 80% to 100%, danger above.
  - The track is a lighter step of the same colour.
  - Over capacity also shows a warning icon and the words "Over capacity", so colour is never the only signal.
- The dashboard refreshes every 60 s while the tab is visible.

### Tests

- `test/db/dashboard.dbtest.ts`, 3 tests:
  - stats leave out epics and archived projects, and count overdue and done windows;
  - active sprint stats;
  - feed order, filtering and resolved names.
- DB suite: 65/65.
- Screenshots of the real app against a seeded throwaway database (Playwright in the scratchpad, not in the repo), in light mode as alex and diego and in dark mode as diego. No console errors. They led to one fix: space under the card headers.

## D. Reports

No schema change. Everything is computed from sprints, issues and activity.

### API (`services/report.service.ts`)

Any workspace member can read reports, viewers included. People outside the workspace get a 403.

| Method | Path | Returns |
|---|---|---|
| GET | `/api/projects/:id/reports/burndown?sprintId=` | One sprint: the active one by default, or any active or completed sprint by id. `{ sprint, committedPoints, points: [{ date, ideal, remaining }] }`. Returns `null` when the project has no active sprint, 400 for a planned sprint, and 404 for a sprint in another project. |
| GET | `/api/projects/:id/reports/velocity` | The last 6 completed sprints, oldest first: `{ sprints: [{ name, committed, completed }], average }`. |
| GET | `/api/projects/:id/reports/breakdown` | Open top-level issues (not epics), with count and points by `status`, `type`, `priority` and `assignee`. Also returns `total` and `points`. |

How the numbers are worked out:

- **Burndown:** one point per calendar day of the sprint.
  - Each day's figure is the total points of the top-level, non-epic issues that were in the sprint and not finished (Done or Canceled) at the end of that day.
  - Sprint membership is rebuilt from `sprintId` activity (moves and edits), and status from `STATUS_CHANGED` activity.
  - An issue counts only from the day it was created.
  - Day 0 is measured at the sprint's start. Days after today, or after the sprint completed, are `null`.
  - The ideal line runs straight from the committed points (the snapshot taken at start) down to 0.
  - Known limit: estimates are today's values. Estimate changes are not replayed.
- **Velocity:**
  - `committed` is `Sprint.committedPoints`.
  - `completed` is the points of the finished issues still in the sprint. Unfinished issues leave a sprint when it completes, so what stays is what was finished.

### Screen (`screens/reports/ReportsPage.tsx`, `/p/:key/reports`)

- **Burndown:**
  - A line chart of remaining points, with a dashed "Ideal" reference line and an end label.
  - A crosshair tooltip shows each day.
  - A sprint picker lists active and completed sprints.
  - A Chart/Table toggle switches to a table view.
- **Velocity:**
  - Grouped columns: committed in muted grey, completed in blue.
  - A dashed "Avg" reference line, a tooltip on each sprint showing the % of commitment, and a table view.
- **Open issues:** ranked bars in one colour, with tabs for Status, Type, Priority and Assignee, and the count, % and points shown on each row.
- **Kanban projects:** only the open-issues breakdown is shown.
- **Chart colours:**
  - New tokens `--chart-1` (the validated default series blue: light #257de0, dark #338ced) and `--chart-muted` (a neutral grey for the comparison series).
  - The grey is below 3:1 contrast. The legend and table view make up for it.

### Tests

- `test/db/reports.dbtest.ts` (5 tests):
  - outsiders refused;
  - no active sprint gives null;
  - burndown rebuilt from a status change and a mid-sprint addition (`[8, 3, 5, 5, null…]`);
  - velocity and a completed sprint's burndown;
  - the four breakdowns.
- DB suite 70/70. Live HTTP 8/8 on a throwaway seeded database with added sprint history.
- Screenshots: light, light with tooltip, and dark. No errors from the reports page.

### Smoke test checklist (to do)

- [ ] `/p/ATL/reports` shows a burndown for the active sprint. Marking an issue done lowers today's point after a refresh.
- [ ] Complete a sprint, then check that it appears in velocity and in the burndown sprint picker.
- [ ] The Table toggle works on both charts. The breakdown tabs switch.
- [ ] A Kanban project shows only the breakdown.
- [ ] A viewer (mei) can open reports.
