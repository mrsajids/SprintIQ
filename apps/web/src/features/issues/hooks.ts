import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '@/api'
import { qk } from '@/lib/query'
import type {
  ActivityRow, Comment, CreateIssueInput, Issue, IssueDetail, IssueFilters, IssuePage, MoveIssueInput, MoveResult, Sprint, UpdateIssueInput,
} from './types'

function toQuery(filters: IssueFilters, cursor?: string, limit = 100) {
  const params = new URLSearchParams({ limit: String(limit) })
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

export const sprintsKey = (projectId: string) => ['projects', projectId, 'sprints'] as const

/** Active, then planned, then completed; each with counts and points. */
export function useSprints(projectId: string | undefined) {
  return useQuery({
    queryKey: sprintsKey(projectId ?? ''),
    queryFn: () => apiFetch<Sprint[]>(`/projects/${projectId}/sprints`),
    enabled: !!projectId,
  })
}

/** Every matching issue in one list (a board needs all its cards), in rank order. */
export function useAllIssues(workspaceId: string | undefined, filters: IssueFilters, enabled = true) {
  return useQuery({
    queryKey: [...qk.issues(workspaceId ?? '', filters), 'all'],
    queryFn: async () => {
      const items: Issue[] = []
      let cursor: string | undefined
      do {
        const page = await apiFetch<IssuePage>(`/workspaces/${workspaceId}/issues?${toQuery({ ...filters }, cursor, 200)}`)
        items.push(...page.items)
        cursor = page.nextCursor ?? undefined
      } while (cursor && items.length < 5000)
      return items
    },
    enabled: !!workspaceId && enabled,
  })
}

/** Status, sprint and position in one request; refreshes boards, lists, details and sprints. */
export function useMoveIssue(workspaceId: string | undefined) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...body }: MoveIssueInput) => apiFetch<MoveResult>(`/tasks/${id}/move`, { method: 'PATCH', body: JSON.stringify(body) }),
    onSettled: (result) =>
      Promise.all([
        client.invalidateQueries({ queryKey: ['workspaces', workspaceId ?? '', 'issues'] }),
        client.invalidateQueries({ queryKey: ['workspaces', workspaceId ?? '', 'issue'] }),
        client.invalidateQueries({ queryKey: ['projects'] }),
        result && client.invalidateQueries({ queryKey: activityKey(result.issue.id) }),
      ]),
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

/* -------------------------------- Sprints -------------------------------- */

export interface SprintInput { name?: string; goal?: string | null; startDate?: string | null; endDate?: string | null }
export type CompleteTarget = 'backlog' | 'next' | (string & {})

/** Create, edit, delete, start and complete sprints of one project; each refreshes sprints and issues. */
export function useSprintActions(workspaceId: string | undefined, projectId: string | undefined) {
  const client = useQueryClient()
  const refresh = () =>
    Promise.all([
      client.invalidateQueries({ queryKey: sprintsKey(projectId ?? '') }),
      client.invalidateQueries({ queryKey: ['workspaces', workspaceId ?? '', 'issues'] }),
      client.invalidateQueries({ queryKey: ['workspaces', workspaceId ?? '', 'issue'] }),
    ])
  const send = <T,>(path: string, method: string, body?: unknown) =>
    apiFetch<T>(path, { method, ...(body !== undefined && { body: JSON.stringify(body) }) })

  return {
    create: useMutation({ mutationFn: (input: SprintInput) => send<Sprint>(`/projects/${projectId}/sprints`, 'POST', input), onSuccess: refresh }),
    update: useMutation({ mutationFn: ({ id, ...input }: SprintInput & { id: string }) => send<Sprint>(`/sprints/${id}`, 'PATCH', input), onSuccess: refresh }),
    remove: useMutation({ mutationFn: (id: string) => send<{ movedToBacklog: number }>(`/sprints/${id}`, 'DELETE'), onSuccess: refresh }),
    start: useMutation({ mutationFn: ({ id, ...input }: SprintInput & { id: string }) => send<Sprint>(`/sprints/${id}/start`, 'POST', input), onSuccess: refresh }),
    complete: useMutation({
      mutationFn: ({ id, moveTo }: { id: string; moveTo: CompleteTarget }) =>
        send<{ sprint: Sprint; moved: number; movedTo: string | null }>(`/sprints/${id}/complete`, 'POST', { moveTo }),
      onSuccess: refresh,
    }),
  }
}
