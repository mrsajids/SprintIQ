import { useCallback } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '@/api'
import type {
  Invitation, InvitationPreview, InvitationWithToken, Member, MyPermissions, PermissionKey, ProjectMember, Role, RolesGrid,
} from './types'

const send = <T,>(path: string, method: string, body?: unknown) =>
  apiFetch<T>(path, { method, ...(body !== undefined && { body: JSON.stringify(body) }) })

export const teamKeys = {
  all: (ws: string) => ['workspaces', ws, 'team'] as const,
  members: (ws: string) => ['workspaces', ws, 'team', 'members'] as const,
  invitations: (ws: string) => ['workspaces', ws, 'team', 'invitations'] as const,
  roles: (ws: string) => ['workspaces', ws, 'team', 'roles'] as const,
  permissions: (ws: string) => ['workspaces', ws, 'team', 'permissions'] as const,
  projectMembers: (ws: string, projectId: string) => ['workspaces', ws, 'team', 'project', projectId] as const,
}

/* ------------------------------- Permissions ------------------------------ */

export function useMyPermissions(ws: string | undefined) {
  return useQuery({
    queryKey: teamKeys.permissions(ws ?? ''),
    queryFn: () => apiFetch<MyPermissions>(`/workspaces/${ws}/permissions`),
    enabled: !!ws,
    staleTime: 60_000,
  })
}

/**
 * `can(key, projectId?)`: whether the signed-in user may do something, for showing or hiding actions.
 * The server enforces the same rules; while permissions load, nothing is allowed.
 */
export function useCan(ws: string | undefined) {
  const { data } = useMyPermissions(ws)
  return useCallback(
    (key: PermissionKey, projectId?: string) => {
      if (!data) return false
      const keys = (projectId && data.projects[projectId]) || data.workspace
      return keys.includes(key)
    },
    [data],
  )
}

/* --------------------------------- Members -------------------------------- */

export function useMembers(ws: string | undefined) {
  return useQuery({ queryKey: teamKeys.members(ws ?? ''), queryFn: () => apiFetch<Member[]>(`/workspaces/${ws}/members`), enabled: !!ws })
}

/** Changes to people refresh the team, permissions (yours may change) and config (assignee lists). */
function useRefreshTeam(ws: string | undefined) {
  const client = useQueryClient()
  return () =>
    Promise.all([
      client.invalidateQueries({ queryKey: teamKeys.all(ws ?? '') }),
      client.invalidateQueries({ queryKey: ['workspaces', ws ?? '', 'config'] }),
      client.invalidateQueries({ queryKey: ['workspaces', ws ?? '', 'projects'] }),
    ])
}

export function useMemberActions(ws: string | undefined) {
  const refresh = useRefreshTeam(ws)
  const client = useQueryClient()
  return {
    update: useMutation({
      mutationFn: ({ userId, ...input }: { userId: string; roleId?: string; capacity?: number }) =>
        send<Member>(`/workspaces/${ws}/members/${userId}`, 'PATCH', input),
      onSuccess: refresh,
    }),
    remove: useMutation({
      mutationFn: (userId: string) => send<{ removed: string; unassignedIssues: number }>(`/workspaces/${ws}/members/${userId}`, 'DELETE'),
      onSuccess: () => Promise.all([refresh(), client.invalidateQueries({ queryKey: ['workspaces', ws ?? '', 'issues'] })]),
    }),
  }
}

/* ------------------------------- Invitations ------------------------------ */

export function useInvitations(ws: string | undefined, enabled = true) {
  return useQuery({
    queryKey: teamKeys.invitations(ws ?? ''),
    queryFn: () => apiFetch<Invitation[]>(`/workspaces/${ws}/invitations`),
    enabled: !!ws && enabled,
  })
}

export function useInvitationActions(ws: string | undefined) {
  const client = useQueryClient()
  const refresh = () => client.invalidateQueries({ queryKey: teamKeys.invitations(ws ?? '') })
  return {
    create: useMutation({
      mutationFn: (input: { email: string; roleId?: string }) => send<InvitationWithToken>(`/workspaces/${ws}/invitations`, 'POST', input),
      onSuccess: refresh,
    }),
    resend: useMutation({ mutationFn: (id: string) => send<InvitationWithToken>(`/invitations/${id}/resend`, 'POST'), onSuccess: refresh }),
    revoke: useMutation({ mutationFn: (id: string) => send(`/invitations/${id}`, 'DELETE'), onSuccess: refresh }),
  }
}

export function useInvitationPreview(token: string | undefined) {
  return useQuery({
    queryKey: ['invitation', token],
    queryFn: () => apiFetch<InvitationPreview>(`/invitations/token/${token}`),
    enabled: !!token,
  })
}

export function useAcceptInvitation() {
  return useMutation({
    mutationFn: (token: string) => send<{ workspaceId: string; workspaceName: string }>(`/invitations/token/${token}/accept`, 'POST'),
  })
}

/* ---------------------------------- Roles --------------------------------- */

export function useRoles(ws: string | undefined) {
  return useQuery({ queryKey: teamKeys.roles(ws ?? ''), queryFn: () => apiFetch<RolesGrid>(`/workspaces/${ws}/roles`), enabled: !!ws })
}

export interface RoleInput { name?: string; description?: string | null; color?: string; permissions?: string[] }

export function useRoleActions(ws: string | undefined) {
  const refresh = useRefreshTeam(ws)
  return {
    create: useMutation({ mutationFn: (input: RoleInput) => send<Role>(`/workspaces/${ws}/roles`, 'POST', input), onSuccess: refresh }),
    update: useMutation({ mutationFn: ({ id, ...input }: RoleInput & { id: string }) => send<Role>(`/roles/${id}`, 'PATCH', input), onSuccess: refresh }),
    remove: useMutation({
      mutationFn: ({ id, reassignTo }: { id: string; reassignTo?: string }) => send(`/roles/${id}`, 'DELETE', reassignTo ? { reassignTo } : undefined),
      onSuccess: refresh,
    }),
  }
}

/* ----------------------------- Project members ----------------------------- */

export function useProjectMembers(ws: string | undefined, projectId: string | undefined) {
  return useQuery({
    queryKey: teamKeys.projectMembers(ws ?? '', projectId ?? ''),
    queryFn: () => apiFetch<ProjectMember[]>(`/projects/${projectId}/members`),
    enabled: !!ws && !!projectId,
  })
}

export function useProjectMemberActions(ws: string | undefined, projectId: string | undefined) {
  const refresh = useRefreshTeam(ws)
  return {
    set: useMutation({
      mutationFn: ({ userId, roleId }: { userId: string; roleId: string | null }) =>
        send<ProjectMember>(`/projects/${projectId}/members/${userId}`, 'PATCH', { roleId }),
      onSuccess: refresh,
    }),
    add: useMutation({
      mutationFn: (userId: string) => send<ProjectMember>(`/projects/${projectId}/members`, 'POST', { userId }),
      onSuccess: refresh,
    }),
    remove: useMutation({ mutationFn: (userId: string) => send(`/projects/${projectId}/members/${userId}`, 'DELETE'), onSuccess: refresh }),
  }
}
