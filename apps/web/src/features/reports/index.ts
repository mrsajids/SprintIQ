import { useQuery } from '@tanstack/react-query'
import { apiFetch } from '@/api'

export interface BurndownPoint { date: string; ideal: number; remaining: number | null }
export interface Burndown {
  sprint: { id: string; name: string; status: 'ACTIVE' | 'COMPLETED'; startDate: string; endDate: string; completedAt: string | null }
  committedPoints: number
  points: BurndownPoint[]
}
export interface VelocitySprint { id: string; name: string; startDate: string | null; endDate: string | null; completedAt: string | null; committed: number; completed: number }
export interface Velocity { sprints: VelocitySprint[]; average: number }
export interface BreakdownGroup { id: string | null; name: string; color: string | null; count: number; points: number }
export interface Breakdown {
  total: number
  points: number
  status: BreakdownGroup[]
  type: BreakdownGroup[]
  priority: BreakdownGroup[]
  assignee: BreakdownGroup[]
}

const key = (projectId: string, report: string, extra?: string) => ['projects', projectId, 'reports', report, extra ?? ''] as const

export function useBurndown(projectId: string | undefined, sprintId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: key(projectId ?? '', 'burndown', sprintId),
    queryFn: () => apiFetch<Burndown | null>(`/projects/${projectId}/reports/burndown${sprintId ? `?sprintId=${sprintId}` : ''}`),
    enabled: !!projectId && enabled,
  })
}

export function useVelocity(projectId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: key(projectId ?? '', 'velocity'),
    queryFn: () => apiFetch<Velocity>(`/projects/${projectId}/reports/velocity`),
    enabled: !!projectId && enabled,
  })
}

export function useBreakdown(projectId: string | undefined) {
  return useQuery({
    queryKey: key(projectId ?? '', 'breakdown'),
    queryFn: () => apiFetch<Breakdown>(`/projects/${projectId}/reports/breakdown`),
    enabled: !!projectId,
  })
}
