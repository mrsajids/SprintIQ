import type {
  Workspace,
  WorkspaceRole,
  WorkspaceMember,
  CreateWorkspaceRequest,
  InviteWorkspaceMemberRequest,
  InviteWorkspaceMemberResponse,
} from '@sprintiq/shared-types'

export type {
  Workspace,
  WorkspaceRole,
  WorkspaceMember,
  CreateWorkspaceRequest,
  InviteWorkspaceMemberRequest,
  InviteWorkspaceMemberResponse,
}

export interface WorkspaceSummary {
  id: string
  name: string
  role: WorkspaceRole
}
