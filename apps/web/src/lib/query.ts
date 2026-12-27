import { QueryClient } from '@tanstack/react-query'
import { ApiError } from '@/api'

/**
 * One client for the app. Requests go through apiFetch, which already adds
 * the access token and refreshes it on 401, so queries need no auth code.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      // Retry network blips, never client errors (400-499).
      retry: (count, error) => !(error instanceof ApiError && error.status < 500) && count < 2,
    },
  },
})

/** Query keys in one place, so invalidation is easy to get right. */
export const qk = {
  preferences: ['me', 'preferences'] as const,
  workspaces: ['workspaces'] as const,
  workspaceConfig: (id: string) => ['workspaces', id, 'config'] as const,
  projects: (workspaceId: string) => ['workspaces', workspaceId, 'projects'] as const,
  issues: (workspaceId: string, filters: object) => ['workspaces', workspaceId, 'issues', filters] as const,
}
