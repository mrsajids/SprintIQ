import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '@/api'
import type { StatusCategory } from '@/design/ui'

export interface TimelineIssue {
  id: string
  key: string
  title: string
  startDate: string | null
  dueDate: string | null
  estimate: number | null
  epicId: string | null
  type: { id: string; name: string; icon: string; color: string; level: 'EPIC' | 'STANDARD' | 'SUBTASK' }
  status: { id: string; name: string; category: StatusCategory; color: string }
  assignee: { id: string; name: string; avatarColor: string | null } | null
}
export interface Milestone { id: string; projectId: string; name: string; date: string; completedAt: string | null }
export interface TimelineLink { id: string; blockerId: string; blockedId: string }
export interface TimelineSprint { id: string; name: string; status: 'PLANNED' | 'ACTIVE' | 'COMPLETED'; startDate: string; endDate: string }
export interface Timeline { issues: TimelineIssue[]; milestones: Milestone[]; dependencies: TimelineLink[]; sprints: TimelineSprint[] }

export interface DependencyRef {
  dependencyId: string
  id: string
  key: string
  title: string
  statusName: string
  statusCategory: StatusCategory
  statusColor: string
}
export interface Dependencies { blockedBy: DependencyRef[]; blocks: DependencyRef[] }

const timelineKey = (projectId: string) => ['projects', projectId, 'timeline'] as const
const depsKey = (taskId: string) => ['tasks', taskId, 'dependencies'] as const

export function useTimeline(projectId: string | undefined) {
  return useQuery({
    queryKey: timelineKey(projectId ?? ''),
    queryFn: () => apiFetch<Timeline>(`/projects/${projectId}/timeline`),
    enabled: !!projectId,
  })
}

/** Dates from a drag; refreshes the timeline and every issue list. */
export function useRescheduleIssue(workspaceId: string | undefined, projectId: string | undefined) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...dates }: { id: string; startDate?: string | null; dueDate?: string | null }) =>
      apiFetch(`/tasks/${id}`, { method: 'PATCH', body: JSON.stringify(dates) }),
    onSettled: () => Promise.all([
      client.invalidateQueries({ queryKey: timelineKey(projectId ?? '') }),
      client.invalidateQueries({ queryKey: ['workspaces', workspaceId ?? '', 'issues'] }),
      client.invalidateQueries({ queryKey: ['workspaces', workspaceId ?? '', 'issue'] }),
    ]),
  })
}

export function useMilestoneActions(projectId: string | undefined) {
  const client = useQueryClient()
  const refresh = () => client.invalidateQueries({ queryKey: timelineKey(projectId ?? '') })
  const json = (method: string, body?: unknown) => ({ method, body: body === undefined ? undefined : JSON.stringify(body) })
  return {
    create: useMutation({ mutationFn: (input: { name: string; date: string }) => apiFetch<Milestone>(`/projects/${projectId}/milestones`, json('POST', input)), onSuccess: refresh }),
    update: useMutation({
      mutationFn: ({ id, ...patch }: { id: string; name?: string; date?: string; completed?: boolean }) => apiFetch<Milestone>(`/milestones/${id}`, json('PATCH', patch)),
      onSuccess: refresh,
    }),
    remove: useMutation({ mutationFn: (id: string) => apiFetch(`/milestones/${id}`, json('DELETE')), onSuccess: refresh }),
  }
}

export function useDependencies(taskId: string | undefined) {
  return useQuery({
    queryKey: depsKey(taskId ?? ''),
    queryFn: () => apiFetch<Dependencies>(`/tasks/${taskId}/dependencies`),
    enabled: !!taskId,
  })
}

export function useDependencyActions(taskId: string) {
  const client = useQueryClient()
  const refresh = () => {
    client.invalidateQueries({ queryKey: ['tasks'] }) // both sides' lists and activity
    client.invalidateQueries({ queryKey: ['projects'], predicate: (q) => q.queryKey[2] === 'timeline' })
  }
  return {
    add: useMutation({
      mutationFn: (input: { blockedBy: string } | { blocks: string }) =>
        apiFetch(`/tasks/${taskId}/dependencies`, { method: 'POST', body: JSON.stringify(input) }),
      onSuccess: refresh,
    }),
    remove: useMutation({
      mutationFn: (dependencyId: string) => apiFetch(`/tasks/${taskId}/dependencies/${dependencyId}`, { method: 'DELETE' }),
      onSuccess: refresh,
    }),
  }
}
