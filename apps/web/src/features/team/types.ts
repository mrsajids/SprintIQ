export interface RoleRef { id: string; name: string; color: string; systemKey: string | null }

export interface Member {
  memberId: string
  userId: string
  name: string
  email: string
  title: string | null
  avatarColor: string | null
  role: RoleRef
  capacity: number
  openIssues: number
  openPoints: number
  joinedAt: string
}

export interface Invitation {
  id: string
  email: string
  role: { id: string; name: string; color: string }
  invitedBy: { id: string; name: string } | null
  expiresAt: string
  expired: boolean
  createdAt: string
}

export interface InvitationWithToken { invitation: Invitation; token: string }

export interface InvitationPreview {
  email: string
  workspace: { id: string; name: string }
  role: { id: string; name: string; color: string }
  invitedBy: { id: string; name: string } | null
  expiresAt: string
  expired: boolean
  accepted: boolean
}

export interface PermissionDef { key: string; label: string; description: string | null; scope: 'WORKSPACE' | 'PROJECT'; position: number }

export interface Role extends RoleRef {
  description: string | null
  builtIn: boolean
  position: number
  permissions: string[]
  memberCount: number
  projectRoleCount: number
}

export interface RolesGrid { permissions: PermissionDef[]; roles: Role[] }

export interface ProjectMember {
  userId: string
  name: string
  email: string
  avatarColor: string | null
  workspaceRole: RoleRef
  projectRole: RoleRef | null
  effectiveRole: RoleRef
  addedAt: string
}

export interface MyPermissions { workspace: string[]; projects: Record<string, string[]> }

export type PermissionKey =
  | 'project.create' | 'project.edit' | 'project.delete' | 'member.invite' | 'member.manage' | 'workflow.edit' | 'settings.billing'
  | 'issue.create' | 'issue.edit' | 'comment.create' | 'issue.delete' | 'sprint.manage'

export const inviteLink = (token: string) => `${window.location.origin}/invite/${token}`
