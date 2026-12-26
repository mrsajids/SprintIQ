/* eslint-disable react-refresh/only-export-components */
// Transient UI state: shell chrome, global dialogs, current project.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { NewIssueInput } from './store'

const KEY = 'sprintiq-proto:ui'

export type IssueView = 'drawer' | 'modal' | 'page' | 'split'

interface Persisted {
  sidebarCollapsed: boolean
  currentProjectKey: string
  issueView: IssueView
}

interface UiValue extends Persisted {
  setSidebarCollapsed: (v: boolean) => void
  toggleSidebar: () => void
  setCurrentProjectKey: (k: string) => void
  setIssueView: (v: IssueView) => void
  mobileNavOpen: boolean
  setMobileNavOpen: (v: boolean) => void
  paletteOpen: boolean
  setPaletteOpen: (v: boolean) => void
  shortcutsOpen: boolean
  setShortcutsOpen: (v: boolean) => void
  issueId: string | null
  openIssue: (id: string | null) => void
  createIssue: { open: boolean; defaults: Partial<NewIssueInput> }
  openCreateIssue: (defaults?: Partial<NewIssueInput>) => void
  closeCreateIssue: () => void
}

const UiContext = createContext<UiValue | null>(null)

function loadPersisted(): Persisted {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return { sidebarCollapsed: false, currentProjectKey: 'ATL', issueView: 'drawer', ...JSON.parse(raw) }
  } catch {
    /* ignore */
  }
  return { sidebarCollapsed: false, currentProjectKey: 'ATL', issueView: 'drawer' }
}

export function UiProvider({ children }: { children: ReactNode }) {
  const [persisted, setPersisted] = useState<Persisted>(loadPersisted)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const [issueId, openIssue] = useState<string | null>(null)
  const [createIssue, setCreateIssue] = useState<{ open: boolean; defaults: Partial<NewIssueInput> }>({ open: false, defaults: {} })

  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(persisted))
  }, [persisted])

  const setSidebarCollapsed = useCallback((v: boolean) => setPersisted((p) => ({ ...p, sidebarCollapsed: v })), [])
  const toggleSidebar = useCallback(() => setPersisted((p) => ({ ...p, sidebarCollapsed: !p.sidebarCollapsed })), [])
  const setCurrentProjectKey = useCallback((k: string) => setPersisted((p) => (p.currentProjectKey === k ? p : { ...p, currentProjectKey: k })), [])
  const setIssueView = useCallback((v: IssueView) => setPersisted((p) => ({ ...p, issueView: v })), [])
  const openCreateIssue = useCallback((defaults: Partial<NewIssueInput> = {}) => setCreateIssue({ open: true, defaults }), [])
  const closeCreateIssue = useCallback(() => setCreateIssue((c) => ({ ...c, open: false })), [])

  const value = useMemo<UiValue>(() => ({
    ...persisted,
    setSidebarCollapsed, toggleSidebar, setCurrentProjectKey, setIssueView,
    mobileNavOpen, setMobileNavOpen,
    paletteOpen, setPaletteOpen,
    shortcutsOpen, setShortcutsOpen,
    issueId, openIssue,
    createIssue, openCreateIssue, closeCreateIssue,
  }), [persisted, setSidebarCollapsed, toggleSidebar, setCurrentProjectKey, setIssueView, mobileNavOpen, paletteOpen, shortcutsOpen, issueId, createIssue, openCreateIssue, closeCreateIssue])

  return <UiContext.Provider value={value}>{children}</UiContext.Provider>
}

export function useUi() {
  const ctx = useContext(UiContext)
  if (!ctx) throw new Error('useUi must be used inside <UiProvider>')
  return ctx
}
