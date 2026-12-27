import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '@/api'
import { qk } from '@/lib/query'
import type { Preferences, WorkspaceConfig } from './types'

export function usePreferences(enabled = true) {
  return useQuery({
    queryKey: qk.preferences,
    queryFn: () => apiFetch<Preferences>('/me/preferences'),
    enabled,
  })
}

/** Saves a partial change; the cache updates at once so the UI never waits. */
export function useUpdatePreferences() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (patch: Partial<Preferences>) =>
      apiFetch<Preferences>('/me/preferences', { method: 'PATCH', body: JSON.stringify(patch) }),
    onMutate: async (patch) => {
      await client.cancelQueries({ queryKey: qk.preferences })
      const previous = client.getQueryData<Preferences>(qk.preferences)
      if (previous) client.setQueryData(qk.preferences, { ...previous, ...patch })
      return { previous }
    },
    onError: (_error, _patch, context) => {
      if (context?.previous) client.setQueryData(qk.preferences, context.previous)
    },
    onSuccess: (saved) => client.setQueryData(qk.preferences, saved),
  })
}

/** Statuses, issue types, priorities, labels, roles and members of a workspace. */
export function useWorkspaceConfig(workspaceId: string | null | undefined) {
  return useQuery({
    queryKey: qk.workspaceConfig(workspaceId ?? ''),
    queryFn: () => apiFetch<WorkspaceConfig>(`/workspaces/${workspaceId}/config`),
    enabled: !!workspaceId,
    staleTime: 5 * 60_000, // configuration changes rarely
  })
}
