import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '@/api'
import { qk } from '@/lib/query'

export interface Transition { from: string; to: string }

const send = (method: string, body?: unknown) => ({ method, body: body === undefined ? undefined : JSON.stringify(body) })
const transitionsKey = (workflowId: string) => ['workflows', workflowId, 'transitions'] as const

export function useTransitions(workflowId: string | undefined) {
  return useQuery({
    queryKey: transitionsKey(workflowId ?? ''),
    queryFn: () => apiFetch<Transition[]>(`/workflows/${workflowId}/transitions`),
    enabled: !!workflowId,
  })
}

/**
 * Every settings change. Names, colours and icons show up on issues, boards and
 * projects, so a change refreshes everything under the workspace (and the list,
 * for a renamed workspace).
 */
export function useSettingsActions(workspaceId: string | undefined) {
  const client = useQueryClient()
  const ws = workspaceId ?? ''
  const refresh = () => {
    client.invalidateQueries({ queryKey: ['workspaces', ws] })
    client.invalidateQueries({ queryKey: qk.workspaces, exact: true })
    client.invalidateQueries({ queryKey: ['workflows'] })
  }
  const m = <I,>(fn: (input: I) => Promise<unknown>) => useMutation({ mutationFn: fn, onSuccess: refresh }) // eslint-disable-line react-hooks/rules-of-hooks
  return {
    saveSettings: m((input: { name?: string; defaultSprintDays?: number; weekStartsOn?: number; timezone?: string }) => apiFetch(`/workspaces/${ws}/settings`, send('PATCH', input))),

    addStatus: m(({ workflowId, ...input }: { workflowId: string; name: string; category: string; color: string }) => apiFetch(`/workflows/${workflowId}/statuses`, send('POST', input))),
    updateStatus: m(({ id, ...patch }: { id: string; name?: string; category?: string; color?: string; wipLimit?: number | null; isInitial?: true }) => apiFetch(`/statuses/${id}`, send('PATCH', patch))),
    orderStatuses: m(({ workflowId, ids }: { workflowId: string; ids: string[] }) => apiFetch(`/workflows/${workflowId}/statuses/order`, send('PUT', { ids }))),
    deleteStatus: m(({ id, moveTo }: { id: string; moveTo?: string }) => apiFetch(`/statuses/${id}`, send('DELETE', { moveTo }))),
    saveTransitions: m(({ workflowId, transitions }: { workflowId: string; transitions: Transition[] }) => apiFetch(`/workflows/${workflowId}/transitions`, send('PUT', { transitions }))),

    addType: m((input: { name: string; icon: string; color: string; level: string }) => apiFetch(`/workspaces/${ws}/issue-types`, send('POST', input))),
    updateType: m(({ id, ...patch }: { id: string; name?: string; icon?: string; color?: string; level?: string; isDefault?: true }) => apiFetch(`/issue-types/${id}`, send('PATCH', patch))),
    orderTypes: m((ids: string[]) => apiFetch(`/workspaces/${ws}/issue-types/order`, send('PUT', { ids }))),
    deleteType: m(({ id, moveTo }: { id: string; moveTo?: string }) => apiFetch(`/issue-types/${id}`, send('DELETE', { moveTo }))),

    addPriority: m((input: { name: string; color: string; icon?: string | null }) => apiFetch(`/workspaces/${ws}/priorities`, send('POST', input))),
    updatePriority: m(({ id, ...patch }: { id: string; name?: string; color?: string; icon?: string | null; isDefault?: boolean }) => apiFetch(`/priorities/${id}`, send('PATCH', patch))),
    orderPriorities: m((ids: string[]) => apiFetch(`/workspaces/${ws}/priorities/order`, send('PUT', { ids }))),
    deletePriority: m(({ id, moveTo }: { id: string; moveTo: string | null }) => apiFetch(`/priorities/${id}`, send('DELETE', { moveTo }))),

    addLabel: m((input: { name: string; color: string }) => apiFetch(`/workspaces/${ws}/labels`, send('POST', input))),
    updateLabel: m(({ id, ...patch }: { id: string; name?: string; color?: string }) => apiFetch(`/labels/${id}`, send('PATCH', patch))),
    deleteLabel: m((id: string) => apiFetch(`/labels/${id}`, send('DELETE'))),
  }
}
