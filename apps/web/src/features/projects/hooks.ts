import { useMutation, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '@/api'
import { qk } from '@/lib/query'
import type { ProjectSummary } from './types'

export interface NewProjectInput {
  workspaceId: string
  name: string
  key?: string
  description?: string | null
  color?: string
  icon?: string
  method?: 'SCRUM' | 'KANBAN'
}

export function useCreateProject() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: NewProjectInput) => apiFetch<ProjectSummary>('/projects', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: (_p, input) => client.invalidateQueries({ queryKey: qk.projects(input.workspaceId) }),
  })
}

/** Optimistic star toggle; rolls back if the request fails. */
export function useToggleFavorite(workspaceId: string) {
  const client = useQueryClient()
  const key = qk.projects(workspaceId)
  return useMutation({
    mutationFn: ({ id, favorite }: { id: string; favorite: boolean }) =>
      apiFetch(`/projects/${id}/favorite`, { method: favorite ? 'PUT' : 'DELETE' }),
    onMutate: async ({ id, favorite }) => {
      await client.cancelQueries({ queryKey: key })
      const previous = client.getQueryData<ProjectSummary[]>(key)
      client.setQueryData<ProjectSummary[]>(key, (list) => list?.map((p) => (p.id === id ? { ...p, isFavorite: favorite } : p)))
      return { previous }
    },
    onError: (_e, _v, ctx) => ctx?.previous && client.setQueryData(key, ctx.previous),
  })
}
