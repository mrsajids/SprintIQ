import { apiFetch } from '@/api'
import type {
  Workspace,
  WorkspaceSummary,
  CreateWorkspaceRequest,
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
