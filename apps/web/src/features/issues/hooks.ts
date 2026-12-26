import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '@/api'
import { qk } from '@/lib/query'
import type { ActivityRow, Comment, CreateIssueInput, Issue, IssueDetail, IssueFilters, IssuePage, SprintRow, UpdateIssueInput } from './types'

function toQuery(filters: IssueFilters, cursor?: string) {
  const params = new URLSearchParams({ limit: '100' })
  for (const [key, value] of Object.entries(filters)) {
    if (Array.isArray(value) ? value.length : value) params.set(key, Array.isArray(value) ? value.join(',') : value)
  }
  if (cursor) params.set('cursor', cursor)
  return params.toString()
}

/** Pages of issues for the workspace, filtered on the server. */
export function useIssues(workspaceId: string | undefined, filters: IssueFilters) {
  return useInfiniteQuery({
    queryKey: qk.issues(workspaceId ?? '', filters),
    queryFn: ({ pageParam }) => apiFetch<IssuePage>(`/workspaces/${workspaceId}/issues?${toQuery(filters, pageParam)}`),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled: !!workspaceId,
    placeholderData: (previous) => previous, // keep rows on screen while filters change
  })
}

export function useCreateIssue(workspaceId: string | undefined) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ projectId, ...input }: CreateIssueInput & { projectId: string }) =>
      apiFetch<Issue>(`/projects/${projectId}/tasks`, { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ['workspaces', workspaceId ?? '', 'issues'] })
      client.invalidateQueries({ queryKey: ['workspaces', workspaceId ?? '', 'issue'] }) // a parent lists its subtasks
      client.invalidateQueries({ queryKey: qk.projects(workspaceId ?? '') }) // issue counts
    },
  })
}

/* ------------------------------ Issue detail ------------------------------ */

const issueKey = (workspaceId: string, key: string) => ['workspaces', workspaceId, 'issue', key.toUpperCase()] as const
const commentsKey = (taskId: string) => ['tasks', taskId, 'comments'] as const
const activityKey = (taskId: string) => ['tasks', taskId, 'activity'] as const

export function useIssue(workspaceId: string | undefined, key: string | null | undefined) {
  return useQuery({
    queryKey: issueKey(workspaceId ?? '', key ?? ''),
    queryFn: () => apiFetch<IssueDetail>(`/workspaces/${workspaceId}/issues/${encodeURIComponent(key!)}`),
    enabled: !!workspaceId && !!key,
  })
}

/** After any change: lists, every open detail (a parent shows its subtasks), the activity feed. */
function useRefreshIssues(workspaceId: string | undefined) {
  const client = useQueryClient()
  return (taskId?: string) => {
    client.invalidateQueries({ queryKey: ['workspaces', workspaceId ?? '', 'issues'] })
    client.invalidateQueries({ queryKey: ['workspaces', workspaceId ?? '', 'issue'] })
    client.invalidateQueries({ queryKey: qk.projects(workspaceId ?? '') })
    if (taskId) client.invalidateQueries({ queryKey: activityKey(taskId) })
  }
}

export function useUpdateIssue(workspaceId: string | undefined) {
  const refresh = useRefreshIssues(workspaceId)
  return useMutation({
    mutationFn: ({ id, ...patch }: UpdateIssueInput & { id: string }) =>
      apiFetch<Issue>(`/tasks/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),
    onSuccess: (issue) => refresh(issue.id),
  })
}

export function useDeleteIssue(workspaceId: string | undefined) {
  const refresh = useRefreshIssues(workspaceId)
  return useMutation({
    mutationFn: (id: string) => apiFetch<void>(`/tasks/${id}`, { method: 'DELETE' }),
    onSuccess: () => refresh(),
  })
}

export function useComments(taskId: string | undefined) {
  return useQuery({
    queryKey: commentsKey(taskId ?? ''),
    queryFn: () => apiFetch<Comment[]>(`/tasks/${taskId}/comments`),
    enabled: !!taskId,
  })
}

export function useActivity(taskId: string | undefined) {
  return useQuery({
    queryKey: activityKey(taskId ?? ''),
    queryFn: () => apiFetch<ActivityRow[]>(`/tasks/${taskId}/activity`),
    enabled: !!taskId,
  })
}

export function useSprints(projectId: string | undefined) {
  return useQuery({
    queryKey: ['projects', projectId ?? '', 'sprints'],
    queryFn: () => apiFetch<SprintRow[]>(`/projects/${projectId}/sprints`),
    enabled: !!projectId,
  })
}

/** Add, edit and delete comments on one issue; each refreshes comments, activity and counts. */
export function useCommentActions(workspaceId: string | undefined, taskId: string) {
  const client = useQueryClient()
  const refresh = useRefreshIssues(workspaceId)
  const done = () => {
    client.invalidateQueries({ queryKey: commentsKey(taskId) })
    refresh(taskId)
  }
  const add = useMutation({
    mutationFn: (body: string) => apiFetch<Comment>(`/tasks/${taskId}/comments`, { method: 'POST', body: JSON.stringify({ body }) }),
    onSuccess: done,
  })
  const edit = useMutation({
    mutationFn: ({ id, body }: { id: string; body: string }) => apiFetch<Comment>(`/comments/${id}`, { method: 'PATCH', body: JSON.stringify({ body }) }),
    onSuccess: done,
  })
  const remove = useMutation({
    mutationFn: (id: string) => apiFetch<void>(`/comments/${id}`, { method: 'DELETE' }),
    onSuccess: done,
  })
  return { add, edit, remove }
}
