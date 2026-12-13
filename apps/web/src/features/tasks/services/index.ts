import { apiFetch } from '@/api'
import type {
  Task,
  ProjectBoard,
  CreateTaskRequest,
  UpdateTaskRequest,
} from '../types'

/**
 * Fetch all tasks in a project grouped by status.
 * GET /api/projects/:id/board
 */
export async function getProjectBoard(projectId: string): Promise<ProjectBoard> {
  return apiFetch<ProjectBoard>(`/projects/${projectId}/board`, {
    method: 'GET',
  })
}

/**
 * Create a new task in a project.
 * POST /api/projects/:id/tasks
 */
export async function createTask(
  projectId: string,
  payload: CreateTaskRequest
): Promise<Task> {
  return apiFetch<Task>(`/projects/${projectId}/tasks`, {
    method: 'POST',
    body: JSON.stringify({
      title: payload.title.trim(),
      description: payload.description?.trim() || null,
    }),
  })
}

/**
 * Update a task's fields, status, or sprint assignment.
 * PATCH /api/tasks/:id
 */
export async function updateTask(
  taskId: string,
  payload: UpdateTaskRequest
): Promise<Task> {
  return apiFetch<Task>(`/tasks/${taskId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}
