import { apiFetch } from '@/api'
import type { Project, CreateProjectRequest } from '../types'

/**
 * List all projects in a workspace.
 * GET /api/workspaces/:id/projects
 */
export async function getWorkspaceProjects(workspaceId: string): Promise<Project[]> {
  return apiFetch<Project[]>(`/workspaces/${workspaceId}/projects`, {
    method: 'GET',
  })
}

/**
 * Create a new project inside a workspace.
 * POST /api/projects
 */
export async function createProject(payload: CreateProjectRequest): Promise<Project> {
  return apiFetch<Project>('/projects', {
    method: 'POST',
    body: JSON.stringify({
      workspaceId: payload.workspaceId,
      name: payload.name.trim(),
      description: payload.description?.trim() || null,
    }),
  })
}
