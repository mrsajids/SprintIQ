# Phase 2: app shell and design system

Branch: `feat/phase-2-app-shell` (branched from `feat/phase-1-data-model`)

Phase 2 is done in three parts:

| Part | Scope | Status |
|---|---|---|
| A. API | `GET` and `PATCH /api/me/preferences`, `GET /api/workspaces/:id/config` | Done |
| B. Web foundation | Design tokens, UI components, TanStack Query | Done |
| C. Shell | Sidebar, top bar, switchers, route skeleton, theme saved to preferences | Done |

## A. API

### `GET /api/me/preferences` and `PATCH /api/me/preferences`

The user's UI preferences, stored in `UserPreference`:

| Field | Values |
|---|---|
| `theme` | `LIGHT`, `DARK`, `SYSTEM` |
| `issueView` | `DRAWER`, `MODAL`, `PAGE`, `SPLIT` |
| `sidebarCollapsed` | boolean |
| `lastWorkspaceId`, `lastProjectId` | id or `null` |

- Until the user saves something, `GET` returns the defaults (`SYSTEM`, `DRAWER`, not collapsed, nulls). The row is created on the first `PATCH`.
- `PATCH` changes only the fields that are sent.
- Invalid values return 400. Both endpoints require login.
- Files: `routes/me.routes.ts`, `controllers/me.controller.ts`, `services/me.service.ts`, `schemas/me.schemas.ts`.

### `GET /api/workspaces/:id/config`

One call returns everything the UI needs to render a workspace:

| Field | Contents |
|---|---|
| `workspace` | Includes `settings` |
| `workflows[]` | Default workflow first; each has its `statuses[]`, ordered |
| `issueTypes[]`, `priorities[]` | Ordered by position |
| `labels[]` | Ordered by name |
| `roles[]` | Each with `permissions[]` (permission keys) |
| `members[]` | User fields, plus `roleId` and `capacity` |

- Members of the workspace only; anyone else gets 403.
- Served from the DB for now. The Redis cache comes in Phase 5, inside `getWorkspaceConfig` in `lookup.service.ts`.

### Verification (2026-12-26)

- `tsc` passes.
- Live test on a throwaway copy of the DB: 7 of 7 checks pass.
  - Preferences: defaults, update, the update persists, an invalid theme returns 400, login is required.
  - Config: complete (6 statuses, 5 types, 4 priorities, 4 roles, Owner has 10 permissions, 1 member). A non-member gets 403.

## B. Web foundation

### Design tokens: `apps/web/src/styles/app-tokens.css`

Ported from the prototype and imported at the top of `globals.css`. They add:
- surfaces: `canvas`, `surface`, `raised`, `subtle`, `overlay`;
- lines and text levels: `line`, `fg`, `fg-2`, `fg-3`;
- feedback colours;
- colours for issue types, priorities and status categories;
- motion (keyframes and `animate-*`).

The landing and auth pages are deliberately left unchanged:

| Kept from shadcn | Why |
|---|---|
| `--primary`, `--muted`, `--ring` | The prototype had the same names with different values. |
| Radius scale | The prototype also defined one; shadcn's (based on 0.75rem) is used everywhere. |
| Tailwind's `shadow-*` | The app's shadows are named `shadow-app-xs` … `shadow-app-xl` instead. |

Body styles (canvas background, 14px text, Inter) apply only inside `.app-shell`. The part C shell must wrap the app in that class.

### Components: `apps/web/src/design/ui`

Copied from the prototype: button, primitives (badge, kbd, card, input, field, progress, empty state, switch, tabs), overlay (dialog, sheet, tooltip, popover, menu), avatar, picker, and the domain icons.

Changes from the prototype:
- **Domain icons draw from database rows.**
  - `IssueTypeIcon` takes `{ name, icon, color }`.
  - `PriorityIcon` takes `{ name, color, icon }` or `null`: `alert-octagon` draws the urgent badge, and `signal-high`, `signal-medium` and `signal-low` draw 3, 2 or 1 bars.
  - `StatusIcon` takes the upper-case `category` and an optional `color`.
  - Unknown icon names fall back to a default, so custom types still render.
- **Avatar** takes `{ id, name, avatarColor? }`. Without a colour, it picks a stable one from the id (`colorFor` in `lib/utils.ts`).
- **Picker** resets its search in the open/close handler instead of an effect, to satisfy the `react-hooks` lint rule.

### Data layer: TanStack Query

- **`lib/query.ts`:**
  - `queryClient`, with a 30-second stale time, no refetch on focus, and retries only for network or 5xx errors.
  - `qk`, the query keys.
- **`features/app-config`:**
  - `usePreferences()`.
  - `useUpdatePreferences()`. It is optimistic: the cache updates at once and rolls back if the request fails.
  - `useWorkspaceConfig(id)`, with a 5-minute stale time.
  - Types for the config response.
- Requests go through the existing `apiFetch`, which already adds the token and refreshes it on 401.
- `App.tsx` wraps everything in `QueryClientProvider`.

### Verification (2026-12-26)

`tsc`, `eslint src` and `npm run build --workspace=web` all pass. The chunk-size warning was already there before.

## C. Shell

New folder `apps/web/src/shell/`, ported from the prototype's shell and fed by real data.

| File | What it does |
|---|---|
| `nav.ts` | Navigation entries: main, project and workspace sections. Each one names the phase that builds its screen. |
| `shell-context.tsx` | `ShellProvider` / `useShell()`. Loads preferences, workspaces and projects with TanStack Query. Picks the current workspace (`lastWorkspaceId`, else the first one) and the current project (the URL `/p/:key`, else `lastProjectId`, else the first one), and saves the project the user opens. |
| `AppShell.tsx` | Sidebar with workspace and project switchers, plus create-workspace and create-project (reusing the existing dialogs). Top bar with breadcrumbs, theme toggle and user menu (theme, sign out). Mobile navigation sheet. Empty state when the user has no workspace. Wrapped in `.app-shell` and `TooltipProvider`. |
| `PlaceholderPage.tsx` | Stand-in for each screen until its phase builds it. Shows "Project not found" for an unknown key. The board placeholder links to the existing board. |

**Saved in preferences, not localStorage:** theme, sidebar collapsed, last workspace, last project. On each visit the saved theme is applied once; any change from the menu or toggle updates the screen and saves at the same time. ThemeProvider still keeps a local copy, so the first paint is right before preferences load.

**Routes** (`routes/index.tsx`, inside `PrivateRoute`):
- In the shell: `/dashboard`, `/issues`, `/issues/:issueKey`, `/projects`, `/p/:key` (redirects to its board), `/p/:key/board|backlog|sprints|timeline|reports|members`, `/team`, `/settings`.
- Kept as they were: `/app` (classic home) and `/projects/:projectId` (current board). The sidebar footer's "Classic view" link goes to `/app`. Both are removed when Phase 4 replaces the board.
- `/dashboard` used to show the classic home page; it now opens the shell.

**Shared types:** `Project` gained optional `color` and `icon`. The API already returned them.

**Not in this part:** global search, notifications and "New issue". They come with the issues work (Phase 3) and notifications (Phase 6).

### Verification

- `npx tsc --noEmit -p tsconfig.app.json`: ok
- `npx eslint src`: ok
- `npm run build --workspace=web`: ok (only the existing chunk-size warning)
- Manual smoke test: done by the user (see the checklist below).

### Smoke test checklist

1. Log in, open `/dashboard`: sidebar, top bar and placeholder appear.
2. Switch workspace, then project: the URL and breadcrumbs follow. Reload: the same workspace and project are still selected.
3. Change the theme, then reload or log in from another browser: the theme is kept.
4. Collapse the sidebar, then reload: it stays collapsed.
5. Narrow the window: the menu button opens the navigation sheet.
6. Open `/p/NOPE/board`: "Project not found" is shown.
7. Sign out: you land on `/login`.
