-- Phase 5C: two new permission keys. Data only, no schema change.

-- New keys (workspaces created from now on get them from bootstrap defaults).
INSERT INTO "Permission" ("key", "label", "description", "scope", "position") VALUES
    ('project.edit', 'Edit project', 'Change project settings and the project team', 'PROJECT', 5),
    ('comment.create', 'Comment', 'Add comments to issues', 'PROJECT', 9)
ON CONFLICT ("key") DO NOTHING;

-- Keep the permission list in its display order.
UPDATE "Permission" SET "position" = CASE "key"
    WHEN 'project.create' THEN 0
    WHEN 'member.invite' THEN 1
    WHEN 'member.manage' THEN 2
    WHEN 'workflow.edit' THEN 3
    WHEN 'settings.billing' THEN 4
    WHEN 'project.edit' THEN 5
    WHEN 'project.delete' THEN 6
    WHEN 'issue.create' THEN 7
    WHEN 'issue.edit' THEN 8
    WHEN 'comment.create' THEN 9
    WHEN 'issue.delete' THEN 10
    WHEN 'sprint.manage' THEN 11
    ELSE "position" END;

-- No one gains or loses anything: until now commenting came with issue.edit,
-- and project settings with project.delete.
INSERT INTO "RolePermission" ("roleId", "permissionKey")
SELECT "roleId", 'comment.create' FROM "RolePermission" WHERE "permissionKey" = 'issue.edit'
ON CONFLICT DO NOTHING;

INSERT INTO "RolePermission" ("roleId", "permissionKey")
SELECT "roleId", 'project.edit' FROM "RolePermission" WHERE "permissionKey" = 'project.delete'
ON CONFLICT DO NOTHING;
