import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '@/api'
import type { StatusCategory } from '@/design/ui'

export type NotificationType = 'MENTION' | 'ASSIGNED' | 'COMMENT' | 'STATUS_CHANGED' | 'SPRINT'

export interface AppNotification {
  id: string
  type: NotificationType
  readAt: string | null
  createdAt: string
  action: string
  actor: { id: string; name: string; avatarColor: string | null }
  project: { id: string; key: string; name: string } | null
  issue: { id: string; key: string; title: string } | null
  status: { id: string; name: string; category: StatusCategory; color: string } | null
  excerpt: string | null
  sprint: { id: string; name: string } | null
}

interface Page { items: AppNotification[]; nextCursor: string | null }

const POLL = 30_000
const keys = {
  all: (ws: string) => ['workspaces', ws, 'notifications'] as const,
  list: (ws: string, unread: boolean) => ['workspaces', ws, 'notifications', 'list', unread] as const,
  count: (ws: string) => ['workspaces', ws, 'notifications', 'count'] as const,
}

/** Unread badge; polls every 30 s while the tab is open. */
export function useUnreadCount(ws: string | undefined) {
  return useQuery({
    queryKey: keys.count(ws ?? ''),
    queryFn: () => apiFetch<{ count: number }>(`/workspaces/${ws}/notifications/unread-count`),
    enabled: !!ws,
    refetchInterval: POLL,
    refetchIntervalInBackground: false,
    select: (d) => d.count,
  })
}

export function useNotifications(ws: string | undefined, unread: boolean, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: keys.list(ws ?? '', unread),
    queryFn: ({ pageParam }) =>
      apiFetch<Page>(`/workspaces/${ws}/notifications?unread=${unread}${pageParam ? `&cursor=${pageParam}` : ''}`),
    initialPageParam: '' as string,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled: !!ws && enabled,
    refetchInterval: enabled ? POLL : false,
  })
}

export function useNotificationActions(ws: string | undefined) {
  const client = useQueryClient()
  const refresh = () => client.invalidateQueries({ queryKey: keys.all(ws ?? '') })
  return {
    read: useMutation({ mutationFn: (id: string) => apiFetch(`/notifications/${id}/read`, { method: 'POST' }), onSuccess: refresh }),
    readAll: useMutation({ mutationFn: () => apiFetch(`/workspaces/${ws}/notifications/read-all`, { method: 'POST' }), onSuccess: refresh }),
  }
}
