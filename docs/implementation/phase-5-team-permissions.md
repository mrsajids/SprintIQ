# Phase 5: Team, roles and permissions

Branch: `feat/phase-5-team-permissions`

| Part | What | Status |
|---|---|---|
| A. Permission checks | Every write route checks a permission; project roles override workspace roles; `GET /workspaces/:id/permissions` | Done |
| B. Members & invitations API | List, change role, change capacity, remove (last owner protected); invitations with a token link | Pending (needs a new `Invitation` table) |
| C. Roles & project members API | Permission grid per role, custom roles, project members and project roles | Pending |
| D. Screens | Team page (members, invitations, roles grid), invite accept page, project Members page, `useCan()` | Pending |

## A. Permission checks

Roles and permissions were already database rows (`Role`, `Permission`, `RolePermission`), seeded per workspace with Owner, Admin, Member and Viewer. Before this part, the API only checked workspace membership.

### How a check works (`services/access.service.ts`)

- `getPermissions(userId, workspaceId, projectId?)` returns the user's permission keys.
  - The workspace **owner** gets every key.
  - If the user's `ProjectMember` row for that project has a `roleId`, that role **replaces** the workspace role inside the project. A project role can lower access as well as raise it.
  - Otherwise the workspace role applies.
- `requirePermission(...)` returns 403 "You don't have permission to do this".
- `getProjectForMember(userId, projectId, permission?)` loads the project and checks the permission if one is given.
- The `requireWorkspacePermission(key)` middleware is for workspace routes. It runs after `workspaceMemberMiddleware`.
- Reading stays open to every workspace member. Viewers can see everything.

### What each action needs

| Action | Permission |
|---|---|
| Create project | `project.create` |
| Edit project settings, archive | `project.delete` (labelled "Archive or delete the project"; a dedicated `project.edit` key can come with part C) |
| Create issue | `issue.create` |
| Edit issue, move on board/backlog, comment, create label | `issue.edit` |
| Delete issue | `issue.delete` |
| Create, edit, delete, start, complete sprint | `sprint.manage` |
| Delete label | `workflow.edit` |
| Invite to workspace | `member.invite` |
| Edit own comment | author only, and still needs `issue.edit` |
| Delete a comment | its author (with `issue.edit`), or anyone with `member.manage` |
| Favorite a project | membership only (personal) |

With the default roles:
- **Viewer:** read only. A viewer can't comment.
- **Member:** creates and edits issues and runs sprints. Members can't delete issues or change project settings.
- **Admin:** everything except billing.
- **Owner:** everything.

### New endpoint

`GET /api/workspaces/:id/permissions` returns `{ workspace: string[], projects: { [projectId]: string[] } }`. `projects` lists only the projects where the user has a project role. Everywhere else, `workspace` applies. Part D's `useCan()` reads this.

### Tests

- `test/db/permissions.dbtest.ts`, 8 tests:
  - viewer can read but not write;
  - member limits;
  - admin and owner (billing);
  - outsider gets 403;
  - deleting labels;
  - comment authorship and moderation;
  - a project role raises and lowers access in that project only;
  - `getMyPermissions`.
- DB suite: 38/38. Unit tests: 15/15.
- Live HTTP against a seeded throwaway database: 11/11.
  - `/permissions` for viewer, member and owner;
  - a viewer can list issues but gets 403 on creating a task, adding a label and inviting;
  - a member gets 403 on creating a project, deleting a task and editing a project, but can create a task.

### Known gap

The web app doesn't hide actions yet. A viewer who tries one gets the server's 403 as an error toast. Part D adds `useCan()` to hide or disable those buttons.
