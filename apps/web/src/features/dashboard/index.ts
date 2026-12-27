import { useQuery } from '@tanstack/react-query'
import { apiFetch } from '@/api'
import type { StatusCategory } from '@/design/ui'

export interface DashboardSprint {
  id: string
  name: string
  goal: string | null
  startDate: string | null
  endDate: string | null
  committedPoints: number | null
  project: { id: string; key: string; name: string; color: string | null; icon: string | null }
  issueCount: number
  doneCount: number
  points: number
  donePoints: number
}

export interface FeedItem {
  id: string
  action: 'CREATED' | 'STATUS_CHANGED' | 'ASSIGNED' | 'COMMENTED' | 'SPRINT_STARTED' | 'SPRINT_COMPLETED' | 'DELETED'
  createdAt: string
  actor: { id: string; name: string; avatarColor: string | null }
  project: { id: string; key: string; name: string } | null
  issue: { id: string; key: string; title: string } | null
  deleted: { key: string | null; title: string | null } | null
  status: { id: string; name: string; category: StatusCategory; color: string } | null
  /** For ASSIGNED: the new assignee, or null when unassigned. */
  assignee?: { id: string; name: string; avatarColor: string | null } | null
  sprint: { id: string; name: string } | null
  excerpt: string | null
}

export interface Dashboard {
  stats: { open: number; inProgress: number; overdue: number; doneLast7: number; donePrev7: number }
  activeSprints: DashboardSprint[]
  activity: FeedItem[]
}

export function useDashboard(ws: string | undefined) {
  return useQuery({
    queryKey: ['workspaces', ws ?? '', 'dashboard'],
    queryFn: () => apiFetch<Dashboard>(`/workspaces/${ws}/dashboard`),
    enabled: !!ws,
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
  })
}
