import { apiFetch } from '@/api'
import type {
  Workspace,
  WorkspaceSummary,
  CreateWorkspaceRequest,
  InviteWorkspaceMemberRequest,
  InviteWorkspaceMemberResponse,
} from '../types'

/**
 * List all workspaces the authenticated user belongs to.
 * GET /api/workspaces
 */
export async function getWorkspaces(): Promise<WorkspaceSummary[]> {
  return apiFetch<WorkspaceSummary[]>('/workspaces', {
    method: 'GET',
  })
}

/**
 * Create a new workspace (creator automatically becomes ADMIN).
 * POST /api/workspaces
 */
export async function createWorkspace(
  payload: CreateWorkspaceRequest
): Promise<Workspace> {
  return apiFetch<Workspace>('/workspaces', {
    method: 'POST',
    body: JSON.stringify({
      name: payload.name.trim(),
    }),
  })
}

/**
 * Invite an existing user to a workspace by email.
 * POST /api/workspaces/:id/invite
 */
export async function inviteWorkspaceMember(
  workspaceId: string,
  payload: InviteWorkspaceMemberRequest
): Promise<InviteWorkspaceMemberResponse> {
  return apiFetch<InviteWorkspaceMemberResponse>(`/workspaces/${workspaceId}/invite`, {
    method: 'POST',
    body: JSON.stringify({
      email: payload.email.trim(),
    }),
  })
}
