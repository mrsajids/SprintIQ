# Phase 5: Team, roles and permissions

Branch: `feat/phase-5-team-permissions`

| Part | What | Status |
|---|---|---|
| A. Permission checks | Every write route checks a permission; project roles override workspace roles; `GET /workspaces/:id/permissions` | Done |
| B. Members & invitations API | List, change role, change capacity, remove (owner protected); invitations with a token link | Done |
| C. Roles & project members API | Permission grid per role, custom roles, project members and project roles, `project.edit` and `comment.create` keys | Done |
| D. Screens | Team page (members, invitations, roles grid), invite accept page, project Members page, `useCan()` | Done (smoke test pending) |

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
| Edit project settings, project team | `project.edit` (added in part C) |
| Archive project | `project.delete` |
| Create issue | `issue.create` |
| Edit issue, move on board/backlog, create label | `issue.edit` |
| Comment | `comment.create` (added in part C) |
| Delete issue | `issue.delete` |
| Create, edit, delete, start, complete sprint | `sprint.manage` |
| Delete label | `workflow.edit` |
| Invite to workspace | `member.invite` |
| Edit own comment | author only, and still needs `comment.create` |
| Delete a comment | its author (with `comment.create`), or anyone with `member.manage` |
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

## B. Members & invitations API

### Database

There is one new table, `Invitation`. The migration is `prisma/migrations/20261226200000_phase5_invitations`: one `CREATE TABLE`, two indexes and three foreign keys. Nothing existing changes.

Applied to the dev database on 2026-12-26, after a full copy was saved as `sprintiq_backup_phase5`.

| Column | Notes |
|---|---|
| `email` | Lowercased. Only a user signed in with this email can accept. |
| `roleId` | The role given on joining. Deleting the role deletes its pending invitations. |
| `tokenHash` | SHA-256 of a random 32-byte token. The token itself is only in the link and is returned once, by create or resend. |
| `invitedById` | Set to null if the inviter's account is deleted. |
| `expiresAt` / `acceptedAt` | Links last 7 days. Accepted rows are kept as a record. Revoking deletes the row. |

### Endpoints

| Method | Path | Who | Notes |
|---|---|---|---|
| GET | `/api/workspaces/:id/members` | any member | Ordered by role, then name. Each row has `openIssues` and `openPoints` (assigned, not done or canceled), `capacity` and `joinedAt`. |
| PATCH | `/api/workspaces/:id/members/:userId` | `member.manage` (capacity: also yourself) | `{ roleId?, capacity? }`. Giving the Owner role transfers ownership: only the owner can do it, and the old owner becomes Admin. The owner's own role can't be changed directly. |
| DELETE | `/api/workspaces/:id/members/:userId` | `member.manage`, or yourself (leave) | The owner can't be removed or leave. Unassigns their open issues in the workspace, clears them as project lead, and removes their project memberships and favorites. Returns `{ removed, unassignedIssues }`. |
| GET | `/api/workspaces/:id/invitations` | `member.invite` | Pending only, with an `expired` flag. |
| POST | `/api/workspaces/:id/invitations` | `member.invite` | `{ email, roleId? }` (default Member). Roles other than Member and Viewer need `member.manage`. The Owner role can't be given by invitation. Inviting someone who is already a member is a 409. Re-inviting a pending email refreshes that invitation. Returns `{ invitation, token }`. |
| POST | `/api/invitations/:id/resend` | `member.invite` | New token and expiry. The old link stops working. |
| DELETE | `/api/invitations/:id` | `member.invite` | Revoke. |
| GET | `/api/invitations/token/:token` | public | For the invite page: workspace, email, role, inviter, `expired`, `accepted`. |
| POST | `/api/invitations/token/:token/accept` | signed in | Email must match (403). Expired or used links return 410. Already a member: OK. Joins the workspace and all its projects. |

The invite link is `<web origin>/invite/<token>`, and the web app builds it. Email sending comes with notifications in Phase 6. Until then the inviter copies the link.

The old `POST /api/workspaces/:id/invite`, which added an existing user directly, was removed in part D, together with the old web `InviteMemberDialog`.

### Tests

- `test/db/members.dbtest.ts`, 8 tests:
  - members list and workload;
  - role and capacity rules;
  - only one owner, plus transfer;
  - remove and leave side effects;
  - invite, preview and accept, including the wrong user;
  - who can invite with which role;
  - re-invite, resend and revoke, where only the newest link works;
  - expired links.
- DB suite: 46/46. Unit tests: 15/15.
- Live HTTP against a seeded throwaway database with the migration applied: 18/18. This covers the full flow: invite, public preview, accept with the wrong account (403), register, accept, see the workspace, leave, revoke.

## C. Roles & project members API

### New permission keys

Migration `20261226210000_phase5_permission_keys` changes data only:

- It adds `project.edit` ("Edit project": settings and the project team) and `comment.create` ("Comment").
- It renumbers `Permission.position` so the grid shows workspace keys first, then project keys in a sensible order.
- **No one gains or loses access.**
  - Every role that had `issue.edit` gets `comment.create`.
  - Every role that had `project.delete` gets `project.edit`.
- Checked on a copy of the dev database, before and after:
  - Owner and Admin gained both keys.
  - Member gained `comment.create`.
  - Viewer still has nothing.
- New workspaces get these keys from `bootstrap.defaults.ts`. The Member role now includes `comment.create`.
- Applied to the dev database on 2026-12-26, after a full copy was saved as `sprintiq_backup_phase5c`.

### Endpoints

| Method | Path | Who | Notes |
|---|---|---|---|
| GET | `/api/workspaces/:id/roles` | any member | `{ permissions, roles }`. Each role has `permissions[]`, `memberCount` and `projectRoleCount`, for the grid. |
| POST | `/api/workspaces/:id/roles` | `member.manage` | `{ name, description?, color?, permissions[] }`. Custom role, added last. Duplicate name returns 409. Unknown key returns 400. |
| PATCH | `/api/roles/:id` | `member.manage` | Any field, including the full `permissions` list. Built-in roles can be renamed and their permissions edited, except Owner, which is locked (400). |
| DELETE | `/api/roles/:id` | `member.manage` | Custom roles only. If people hold the role, returns 409 unless `{ reassignTo }` moves them (not to Owner). Project roles using it are cleared, and its pending invitations are deleted. |
| GET | `/api/projects/:id/members` | any member | The project team: `workspaceRole`, `projectRole` (or null) and `effectiveRole`. The owner always gets the Owner role. |
| POST | `/api/projects/:id/members` | `project.edit` | `{ userId, roleId? }`. Adds a workspace member to the team. |
| PATCH | `/api/projects/:id/members/:userId` | `project.edit` | `{ roleId }`; `null` clears the project role. |
| DELETE | `/api/projects/:id/members/:userId` | `project.edit` | Removes them from the team. |

**No escalation.** Nobody can grant a permission they don't have themselves:
- when creating or widening a role, checked against workspace permissions;
- when setting a project role, checked against their permissions in that project.

The Owner role can't be used as a project role, and the workspace owner can't be given a project role.

**Project privacy:** the team list and project roles change *what* people can do in a project. Projects are not private yet: every workspace member can still read every project, and removing someone from the team mostly clears their project role. Private projects could come later.

### Tests

- `test/db/roles.dbtest.ts`, 9 tests:
  - key order and defaults;
  - `project.edit` vs `project.delete`;
  - `comment.create`;
  - custom role create, edit, list and duplicates;
  - no escalation, Owner locked;
  - delete with `reassignTo`;
  - project team rows;
  - project roles set, cleared and not escalated;
  - remove and re-add, outsiders refused.
- DB suite: 55/55. Unit tests: 15/15.
- Live HTTP against a seeded throwaway database: 13/13. A viewer given a project role can comment in that project, and `/permissions` shows the override.

## D. Screens

| File | What it does |
|---|---|
| `features/team/{types,hooks,index}.ts` | Queries and mutations for members, invitations, roles, project members and `GET /permissions`. `useCan(ws)` returns `can(key, projectId?)`. A project role's permissions apply inside that project, the workspace permissions apply everywhere else, and nothing is allowed while they load. Changes to people refresh the team, permissions, config and projects. |
| `shell/shell-context.tsx` | Exposes `can`, so every screen shares one permissions query. |
| `screens/team/TeamPage.tsx` | `/team`, with tabs. **Members:** search, a role picker (needs `member.manage`; the owner is shown with a crown), capacity you can edit inline (yours, or anyone's if you manage members), open issues and points against capacity, joined date. Row menu: Make owner (owner only, confirmed), Remove, or Leave. **Invitations** (needs `member.invite`): pending invitations with role, inviter and expiry, plus New link and Revoke. **Roles & permissions:** the grid, grouped into Workspace and Projects. Ticking a box saves straight away (needs `member.manage`; Owner is always all ticked). Role menus: Edit, and Delete for custom roles, which asks where to move the role's members. New role: name, description, colour, and "start with the permissions of". |
| `screens/team/TeamDialogs.tsx` | Invite dialog: email plus role. Without `member.manage` only Member and Viewer are offered. It shows the link once, with a copy button. Also `RoleDialog`, `RolePicker` and `CopyLink`. |
| `screens/invite/InvitePage.tsx` | `/invite/:token`, a public route. Signed out, it shows the workspace, role and inviter, then "Create an account" (email prefilled) or "Sign in", and both come back to this page. Signed in as the invited email, "Accept" sets the workspace as last used and opens `/dashboard`. Signed in as someone else, it explains and offers to sign in with another account. Expired, used or revoked links show why they can't be used. |
| `screens/projects/ProjectMembersPage.tsx` | `/p/:key/members`. The project team with workspace role, project role (a picker, needs `project.edit`), the role that applies, Lead badge, and Add people and Remove. |
| Sign-up and log-in forms | Both keep the "come back to" location and pass it between each other. Sign-up prefills the invited email. |

**Actions hidden or read-only by permission:**
- **Issue detail** (`issue.edit`): fields, title and description are read-only. A disabled fieldset covers all property pickers.
- **Issue detail, other actions:** adding a subtask needs `issue.create`. Commenting needs `comment.create`; without it there's a note instead of the box. Editing your own comment needs `comment.create`. Deleting a comment needs `comment.create` (own) or `member.manage`. Delete issue needs `issue.delete`.
- **Board and backlog:** dragging needs `issue.edit` (the sensors are turned off). The "+" and Add issue buttons need `issue.create`. Sprint buttons need `sprint.manage`.
- **Sprints page:** Start, Complete, Edit, Delete and Create need `sprint.manage`.
- **New issue:**
  - The top bar button and the "C" shortcut show only if you can create issues in at least one project.
  - The same goes for the Issues page buttons.
  - The dialog lists only projects where you can create.
- **Projects:** New project and the sidebar's Create project need `project.create`.

Checks: `tsc`, `eslint` and `npm run build` pass. API DB tests: 55/55. Not yet tested in a browser.

### Smoke test checklist (to do)

- Log in as **alex** (owner).
  - Team → Members: change diego's capacity; make mei a Member, then a Viewer again.
  - Invite `new@demo.sprintiq.dev` as Viewer and copy the link.
- Open the link in a private window.
  - Create an account with that email: it comes back to the invite page.
  - Accept: the dashboard opens in the new workspace.
- Invitations tab: New link (the old link now says it isn't valid), then Revoke.
- Roles: tick "Comment" for Viewer; mei can now comment. Untick it again.
- New role "QA" from Member, then delete it with people moved to Member.
- ATL → Members: give mei the Member project role. As mei, ATL issues are editable but MOB issues are read-only.
- Log in as **mei** (viewer):
  - no New issue button, no drag on the board, no sprint buttons;
  - the issue detail is read-only with no comment box;
  - Team shows no Invite button and no Invitations tab.
- Log in as **diego** (member): can invite only as Member or Viewer, can't change roles, can edit his own capacity, can't delete issues.
