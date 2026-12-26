import type { Project, CreateProjectRequest } from '@sprintiq/shared-types'

export type { Project, CreateProjectRequest }

export type ProjectHealth = 'ON_TRACK' | 'AT_RISK' | 'OFF_TRACK' | 'COMPLETED' | 'PAUSED'

/** A project as GET /workspaces/:id/projects returns it (Phase 3). */
export interface ProjectSummary extends Project {
  key: string
  color: string
  icon: string
  workflowId: string
  method: 'SCRUM' | 'KANBAN'
  health: ProjectHealth
  startDate: string | null
  targetDate: string | null
  archivedAt: string | null
  lead: { id: string; name: string } | null
  isFavorite: boolean
  issueCount: number
  doneCount: number
  memberCount: number
}
