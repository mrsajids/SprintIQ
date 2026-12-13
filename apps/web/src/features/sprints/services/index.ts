import { apiFetch } from '@/api'
import type {
  Sprint,
  CreateSprintRequest,
  UpdateSprintRequest,
} from '../types'

/**
 * List all sprints in a project.
 * GET /api/projects/:id/sprints
 */
export async function getProjectSprints(projectId: string): Promise<Sprint[]> {
  return apiFetch<Sprint[]>(`/projects/${projectId}/sprints`, {
    method: 'GET',
  })
}

/**
 * Create a new sprint in a project.
 * POST /api/projects/:id/sprints
 */
export async function createSprint(
  projectId: string,
  payload: CreateSprintRequest
): Promise<Sprint> {
  return apiFetch<Sprint>(`/projects/${projectId}/sprints`, {
    method: 'POST',
    body: JSON.stringify({
      name: payload.name.trim(),
      goal: payload.goal?.trim() || null,
      status: payload.status,
      startDate: payload.startDate || null,
      endDate: payload.endDate || null,
    }),
  })
}

/**
 * Update an existing sprint.
 * PATCH /api/sprints/:id
 */
export async function updateSprint(
  sprintId: string,
  payload: UpdateSprintRequest
): Promise<Sprint> {
  return apiFetch<Sprint>(`/sprints/${sprintId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}
