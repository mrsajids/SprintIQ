# Phase 7: Configuration and quality

| Part | What | Status |
|---|---|---|
| A. Settings API | Statuses, allowed moves, issue types, priorities, labels, workspace settings | Done |
| B. Settings screen | `/settings` tabs: General, Workflow, Issue types, Priorities, Labels | Done (smoke test pending) |
| C. Cleanup | Old web scaffolding, the `/api/protected` check, the old board endpoint | Done |
| D. Quality | Test coverage for the core flows, coverage report, phase progress page | Done |

No schema change in this phase. All the tables have been in place since Phase 1.

## A. Settings API

### Permissions

- **Statuses, allowed moves, issue types, priorities and labels:** need `workflow.edit` (Owner and Admin by default). Reading allowed moves needs membership only. Everything else is read through `GET /workspaces/:id/config`.
- **Workspace name and settings:** need `member.manage`. This avoids adding a new permission key, which would need a database data change.

### Endpoints

| Method | Path | Body | Notes |
|---|---|---|---|
| POST | `/api/workflows/:id/statuses` | `{ name, category, color, wipLimit? }` | Added at the end. A duplicate name gets a 409. |
| PATCH | `/api/statuses/:id` | `{ name?, category?, color?, wipLimit?, isInitial?: true }` | `isInitial` can only be set to true; that unsets the previous initial status. `wipLimit: null` removes the limit. |
| PUT | `/api/workflows/:id/statuses/order` | `{ ids }` | Every status of the workflow, in the new order. |
| DELETE | `/api/statuses/:id` | `{ moveTo }` (or `?moveTo=`) | `moveTo` is required when the status has issues. If the deleted status was the initial one, the target status becomes initial. |
| GET / PUT | `/api/workflows/:id/transitions` | `{ transitions: [{ from, to }] }` | PUT replaces the whole set. An empty list allows any move. |
| POST | `/api/workspaces/:id/issue-types` | `{ name, icon, color, level }` | `icon` is a lucide icon name. |
| PATCH | `/api/issue-types/:id` | `{ name?, icon?, color?, level?, isDefault?: true }` | Only a standard type can be the default. |
| PUT | `/api/workspaces/:id/issue-types/order` | `{ ids }` | |
| DELETE | `/api/issue-types/:id` | `{ moveTo }` | Its issues move to `moveTo`, which must have the same level. The default type can't be deleted. |
| POST | `/api/workspaces/:id/priorities` | `{ name, color, icon? }` | |
| PATCH | `/api/priorities/:id` | `{ name?, color?, icon?, isDefault? }` | `isDefault: false` means new issues get no priority. |
| PUT | `/api/workspaces/:id/priorities/order` | `{ ids }` | |
| DELETE | `/api/priorities/:id` | `{ moveTo? }` | Its issues move to `moveTo`, or lose their priority when `moveTo` is null or left out. |
| PATCH | `/api/labels/:id` | `{ name?, color? }` | Creating and deleting labels already existed. |
| PATCH | `/api/workspaces/:id/settings` | `{ name?, defaultSprintDays?, weekStartsOn?, timezone? }` | Sprint length is 1–60 days. Week start is 0–6 (0 = Sunday). The timezone must be a valid IANA name. |

### Rules

- **Statuses:**
  - **Required categories:** a workflow always keeps at least one status in each of To Do, In Progress and Done. A category change or delete that would break this is refused with a 400.
  - **Completion dates follow the category:** when a status moves into Done, its issues get `completedAt`; when it moves out, they lose it. The same happens to issues moved by a delete.
  - **No activity rows:** bulk moves (deleting a status, type or priority) don't write activity, so they don't flood notifications.
- **Issue types:**
  - **Level changes:** a type's level can't change while issues use it (409).
  - **Standard types:** the workspace keeps at least one standard type.
- **Allowed moves** are now checked on issue edits too (`PATCH /tasks/:id` with a status), not only on board moves. Both use the same helper, `assertTransition` in `lookup.service.ts`.

### Tests

- `test/db/config.dbtest.ts` (7 tests):
  - **Statuses:** add, rename and reorder; the initial status; the required categories; delete with a move; completion dates following a category change.
  - **Allowed moves:** applied to both issue edits and board moves.
  - **Issue types:** default, level guard, delete with a move to the same level, reorder.
  - **Priorities:** default on and off, delete moving or clearing issues.
  - **Labels and settings:** label rename clash, workspace settings.
  - Members refused throughout.
- DB suite 83/83. Unit tests 15/15. Live HTTP 23/23 on a throwaway seeded database, covering:
  - admin and member permissions;
  - validation errors;
  - `moveTo` passed in the query string;
  - an issue edit refused by the allowed moves;
  - the config endpoint showing the changes.

## B. Settings screen

`/settings` (`screens/settings/`) replaces the placeholder. The tab is kept in the URL (`?tab=workflow`, `types`, `priorities`, `labels`).

| Tab | What you can do |
|---|---|
| General | Workspace name, default sprint length, week start, timezone (every IANA zone). Save and Discard buttons. |
| Workflow | **Statuses:** drag to reorder; edit the colour and name inline (saved on Enter or blur), the category and the WIP limit (blank = none); "Start here" picks the status new issues start in; delete asks where its issues go. The delete button is disabled on the last To Do, In Progress or Done status. **Allowed moves:** a From × To grid of checkboxes, saved together. Each row shows "Any move" when nothing is ticked. |
| Issue types | Drag to reorder; edit the colour, name, icon (the icon set the app draws) and level; "Make default" (standard types only). Delete asks for a type of the same level to move issues to; it's disabled on the default type and the last standard type. |
| Priorities | Drag to reorder; edit the colour, name and icon (urgent badge, or 1–3 bars); a Default switch (off = new issues get no priority). Delete moves issues to another priority, or to none. |
| Labels | Rename and recolour inline, delete (with a confirm), add. |

Other details:

- **Read-only view:** without the permission (`member.manage` for General, `workflow.edit` for the rest), every control is disabled. Drag handles, add forms and delete buttons are hidden, and a lock notice explains why. Adding labels follows the existing rule (`issue.edit`).
- **Refresh:** every change refreshes everything under the workspace (config, issues, projects) and the workspace list, so new names and colours show up everywhere straight away.
- **Errors:** errors from the API, such as a duplicate name or a missing required category, show in a toast.
- **Timeline:** the week grid now starts on the workspace's week-start day (it used to always start on Monday).

### Checks

- tsc, eslint and the web build pass. API tsc passes.
- Browser run on a throwaway seeded database, as Alex (owner):
  - saved General settings (sprint length 10, week starting Sunday);
  - added a status, renamed it and set a WIP limit;
  - ticked an allowed move and saved it ("1 allowed");
  - dragged the new status to the top;
  - deleted it through the move dialog;
  - added an issue type and made it the default;
  - added a label.
- As Mei (viewer, dark mode): no add forms or drag handles, inputs disabled, lock notice shown.
- No failed requests.
- Screenshots: General, Workflow, the delete dialog, Issue types, Priorities, viewer dark.

### Smoke test checklist (to do)

- [ ] Rename a status, then check the board column shows the new name.
- [ ] Add a "To Do → In Progress" rule only, then try dragging a To Do card to Done (refused) and to In Progress (allowed).
- [ ] Delete a status that has issues: they move to the status you picked.
- [ ] Make a new issue type the default, then create an issue: it uses that type.
- [ ] Turn the default priority off: new issues have no priority.
- [ ] Change the week start: the timeline's week grid follows it.
- [ ] As diego (member) or mei (viewer): everything is read-only.

## C. Cleanup

The candidates came from an import trace starting at `main.tsx`. Nothing reached any of them, and the user approved the list before anything was deleted.

**Web: deleted**
- **Old starter placeholders:** `store/index.ts`, `store/rootReducer.ts`, `constants/index.ts`, `types/index.ts`, `utils/index.ts`, `hooks/index.ts` (`hooks/useDebounce.ts` stays), `lib/index.ts`.
- **Unused components and auth leftovers:** `components/ui/separator.tsx`, `features/auth/store/index.ts`, `features/auth/hooks/useAuth.ts`, `features/auth/utils/index.ts` (`features/auth/utils/token.ts` stays), `features/user-profile/index.ts`.
- **Old switcher:** `features/workspaces/components/WorkspaceSwitcher.tsx` and its export. The shell has its own switcher.

**Web: login check**
- **Before:** on page load, the stored login was checked with `GET /api/protected`, which doesn't exist (a 404 on every load).
- **Now:** `verifySession()` calls `GET /api/me/preferences`. An expired token is still refreshed by `apiFetch`, and an invalid one still signs out.
- **Removed:** `getProtected`, `testProtected` (never called) and the `ProtectedResponse` type, from the auth context, auth types and `shared-types`.

**API**
- Removed `GET /api/projects/:id/board`, along with its `getBoard` controller, `getProjectBoard` in `task.service.ts` and the `ProjectBoard` type in `shared-types`. Nothing called it; the board screen uses the issues endpoint.
- Also removed the `TaskStatus` import that became unused.

### Checks

- **Builds:** shared-types build, API tsc, web tsc, eslint and the web build all pass.
- **Tests:** unit 15/15, DB 83/83.
- **Browser run on a throwaway seeded database:**
  - visited every screen and reloaded: no `/protected` calls and no failed requests;
  - the board renders normally;
  - a broken stored token ends on `/login`;
  - the old board endpoint now returns 404.

## D. Quality

**App split.** `apps/api/src/app.ts` builds the Express app and exports it; `src/index.ts` only connects Redis and Prisma and calls `listen`. Tests can now start the real app on a random port.

**New tests**

| File | Tests | What it covers |
|---|---|---|
| `test/db/http.dbtest.ts` | 9 | The real app over HTTP: register, login, refresh, logout and guards; workspace config and settings; projects (create, edit, favourite, archive); the issue lifecycle (create, move, comment, activity, delete); sprint plan, start and complete with burndown; invite and accept; notifications, dashboard; roles, members and project role overrides; milestones, dependencies, timeline, reports. Skipped with a warning when Redis isn't running. |
| `test/schemas.test.ts` | 5 | Edge cases for the settings and timeline schemas. |

**Coverage report**

`npm run test:coverage` (in `apps/api`) runs the unit and DB tests together with v8 coverage over `src/` (generated Prisma code and `index.ts` left out). It prints a summary and writes an HTML report to `apps/api/coverage/` (git-ignored).

| | Before | After |
|---|---|---|
| Statements | 81.4% | 92.6% |
| Branches | — | 82.3% |
| Functions | — | 94.5% |
| Lines | — | 95.6% |

Test counts: `npm test` 20, `npm run test:db` 92, coverage run 112. All pass.

**Phase progress page.** `docs/phase 1/task-app/implementation-phases.html` now lists what Phases 6 and 7 really contain. Finished steps of Phases 1–7 are ticked automatically on the first visit; your own ticks are kept. Still open: email notifications (skipped), the responsive and dark-mode pass, and Docker and CI.
