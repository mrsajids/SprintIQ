# SprintIQ prototype

A simple, clickable overview of how SprintIQ could look. Mock data only: it has no API proxy and never touches `apps/web` or `apps/api`.

Run from the repo root:

```
npx vite prototype
```

Then open http://localhost:5174.

## Screens

- Dashboard, Projects, Issues
- Per project: Board (drag cards between columns), Backlog, Sprints, Timeline, Members, Reports
- Team, Settings (General, Workflow, Roles & permissions)

## Things to try

- **Issue detail**: click any issue. Settings → General → "Open issues as" switches between Drawer, Modal, Full page and Split view.
- **Roles**: Settings → Roles & permissions to create custom roles; Project → Members to give someone a project-specific role.
- **Links**: `#/issues?view=modal&issue=ATL-105` opens an issue in a chosen layout; `#/settings?tab=roles` opens a settings tab.
- Light/dark toggle is in the top bar. "Reset demo data" is in the avatar menu.

Changes are kept in the browser's localStorage. This folder is outside the npm workspaces, so CI, the lockfile and the Dockerfiles ignore it. Delete it to remove the prototype completely.
