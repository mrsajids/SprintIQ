/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useMatch, useNavigate, useSearchParams } from 'react-router-dom'
import { qk } from '@/lib/query'
import { getWorkspaces, type WorkspaceSummary } from '@/features/workspaces'
import { apiFetch } from '@/api'
import type { ProjectSummary } from '@/features/projects'
import { usePreferences, useUpdatePreferences, type Preferences } from '@/features/app-config'
import { useCan, type PermissionKey } from '@/features/team'

interface ShellState {
  prefs: Preferences | undefined
  workspaces: WorkspaceSummary[]
  workspace: WorkspaceSummary | null
  projects: ProjectSummary[]
  /** Project in the URL, else the last one used, else the first. */
  project: ProjectSummary | null
  loading: boolean
  switchWorkspace: (id: string) => void
  savePrefs: (patch: Partial<Preferences>) => void
  /** The shared "New issue" dialog; defaults pre-fill it. */
  newIssue: NewIssueDefaults | null
  openNewIssue: (defaults?: NewIssueDefaults) => void
  closeNewIssue: () => void
  /** Key of the issue shown in the drawer / modal / split pane (`?issue=` in the URL). */
  openIssueKey: string | null
  /** Opens an issue the way the user's "Open issues as" preference says. */
  openIssue: (key: string) => void
  closeIssue: () => void
  /** Whether the user may do something (in a project, when given). Hides actions; the API enforces it. */
  can: (key: PermissionKey, projectId?: string) => boolean
}

export interface NewIssueDefaults { projectId?: string; statusId?: string; typeId?: string; sprintId?: string }

const ShellContext = createContext<ShellState | null>(null)

export function ShellProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate()
  const keyMatch = useMatch('/p/:key/*')
  const urlKey = keyMatch?.params.key

  const prefsQuery = usePreferences()
  const prefs = prefsQuery.data
  const { mutate } = useUpdatePreferences()
  const savePrefs = useCallback((patch: Partial<Preferences>) => mutate(patch), [mutate])

  const wsQuery = useQuery({ queryKey: qk.workspaces, queryFn: getWorkspaces })
  const workspaces = useMemo(() => wsQuery.data ?? [], [wsQuery.data])
  const workspace = workspaces.find((w) => w.id === prefs?.lastWorkspaceId) ?? workspaces[0] ?? null

  const projQuery = useQuery({
    queryKey: qk.projects(workspace?.id ?? ''),
    queryFn: () => apiFetch<ProjectSummary[]>(`/workspaces/${workspace!.id}/projects`),
    enabled: !!workspace,
  })
  const projects = useMemo(() => projQuery.data ?? [], [projQuery.data])
  const project =
    (urlKey && projects.find((p) => p.key === urlKey)) ||
    projects.find((p) => p.id === prefs?.lastProjectId) ||
    projects[0] ||
    null

  // Remember the project the user is looking at, so the next visit starts there.
  const urlProjectId = urlKey ? projects.find((p) => p.key === urlKey)?.id : undefined
  useEffect(() => {
    if (prefs && urlProjectId && prefs.lastProjectId !== urlProjectId) mutate({ lastProjectId: urlProjectId })
  }, [prefs, urlProjectId, mutate])

  const switchWorkspace = useCallback(
    (id: string) => {
      mutate({ lastWorkspaceId: id, lastProjectId: null })
      navigate('/dashboard')
    },
    [mutate, navigate],
  )

  const [params, setParams] = useSearchParams()
  const openIssueKey = params.get('issue')
  const issueView = prefs?.issueView ?? 'DRAWER'
  const openIssue = useCallback(
    (key: string) => {
      if (issueView === 'PAGE') return navigate(`/issues/${key}`)
      setParams((p) => { p.set('issue', key); return p })
    },
    [issueView, navigate, setParams],
  )
  const closeIssue = useCallback(() => setParams((p) => { p.delete('issue'); return p }), [setParams])

  const [newIssue, setNewIssue] = useState<NewIssueDefaults | null>(null)
  const openNewIssue = useCallback((defaults: NewIssueDefaults = {}) => setNewIssue(defaults), [])
  const closeNewIssue = useCallback(() => setNewIssue(null), [])
  const can = useCan(workspace?.id)

  const value: ShellState = {
    prefs,
    workspaces,
    workspace,
    projects,
    project,
    loading: prefsQuery.isLoading || wsQuery.isLoading || (!!workspace && projQuery.isLoading),
    switchWorkspace,
    savePrefs,
    newIssue,
    openNewIssue,
    closeNewIssue,
    openIssueKey,
    openIssue,
    closeIssue,
    can,
  }
  return <ShellContext.Provider value={value}>{children}</ShellContext.Provider>
}

export function useShell() {
  const ctx = useContext(ShellContext)
  if (!ctx) throw new Error('useShell must be used inside ShellProvider')
  return ctx
}
