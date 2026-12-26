/* eslint-disable react-refresh/only-export-components */
// In-memory mock database with localStorage persistence. No network access, ever.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createSeed, DB_VERSION } from '@/mock/seed'
import type { DB, Issue, IssueType, Priority, Project, Sprint, WorkflowStatus, Member } from '@/mock/types'

const STORAGE_KEY = 'sprintiq-proto:db'

function load(): DB {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as DB
      if (parsed.version === DB_VERSION) return parsed
    }
  } catch {
    /* ignore corrupt storage */
  }
  return createSeed()
}

export interface NewIssueInput {
  projectId: string
  type: IssueType
  title: string
  description?: string
  statusId?: string
  priority?: Priority
  assigneeId?: string | null
  estimate?: number | null
  sprintId?: string | null
  epicId?: string | null
  parentId?: string | null
  labels?: string[]
}

interface Lookups {
  member: Map<string, Member>
  project: Map<string, Project>
  projectByKey: Map<string, Project>
  status: Map<string, WorkflowStatus>
  issue: Map<string, Issue>
  issueByKey: Map<string, Issue>
  sprint: Map<string, Sprint>
}

interface StoreValue {
  db: DB
  lk: Lookups
  me: Member
  /** Escape hatch for screens: produce the next DB from the current one. */
  mutate: (fn: (db: DB) => DB) => void
  createIssue: (input: NewIssueInput) => Issue
  updateIssue: (id: string, patch: Partial<Issue>) => void
  markNotificationsRead: (ids?: string[]) => void
  reset: () => void
}

const StoreContext = createContext<StoreValue | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [db, setDb] = useState<DB>(load)
  const dbRef = useRef(db)
  dbRef.current = db

  // Persist (debounced)
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(db))
      } catch {
        /* storage full or disabled: prototype keeps working in memory */
      }
    }, 250)
    return () => clearTimeout(t)
  }, [db])

  const lk = useMemo<Lookups>(() => ({
    member: new Map(db.members.map((m) => [m.id, m])),
    project: new Map(db.projects.map((p) => [p.id, p])),
    projectByKey: new Map(db.projects.map((p) => [p.key, p])),
    status: new Map(db.workflow.statuses.map((s) => [s.id, s])),
    issue: new Map(db.issues.map((i) => [i.id, i])),
    issueByKey: new Map(db.issues.map((i) => [i.key, i])),
    sprint: new Map(db.sprints.map((s) => [s.id, s])),
  }), [db])

  const mutate = useCallback((fn: (d: DB) => DB) => setDb((d) => fn(d)), [])

  const createIssue = useCallback((input: NewIssueInput): Issue => {
    const d = dbRef.current
    const project = d.projects.find((p) => p.id === input.projectId)!
    const maxNo = d.issues
      .filter((i) => i.projectId === project.id)
      .reduce((m, i) => Math.max(m, Number(i.key.split('-')[1]) || 0), 0)
    const now = new Date().toISOString()
    const sprint = input.sprintId ? d.sprints.find((s) => s.id === input.sprintId) : null
    const issue: Issue = {
      id: `i-${project.key.toLowerCase()}-${maxNo + 1}-${Date.now().toString(36)}`,
      key: `${project.key}-${maxNo + 1}`,
      projectId: project.id,
      type: input.type,
      title: input.title.trim(),
      description: input.description?.trim() ?? '',
      statusId: input.statusId ?? (input.sprintId ? 's-todo' : 's-backlog'),
      priority: input.priority ?? 'none',
      assigneeId: input.assigneeId ?? null,
      reporterId: d.currentUserId,
      sprintId: input.sprintId ?? null,
      epicId: input.epicId ?? null,
      parentId: input.parentId ?? null,
      labels: input.labels ?? [],
      estimate: input.estimate ?? null,
      rank: Math.min(0, ...d.issues.filter((i) => i.projectId === project.id).map((i) => i.rank)) - 1000,
      startDate: sprint?.startDate ?? null,
      dueDate: sprint?.endDate ?? null,
      createdAt: now,
      updatedAt: now,
      completedAt: null,
    }
    setDb((cur) => ({
      ...cur,
      issues: [...cur.issues, issue],
      activity: [
        { id: `a-${Date.now()}`, actorId: cur.currentUserId, verb: 'created', issueId: issue.id, projectId: project.id, detail: issue.title, createdAt: now },
        ...cur.activity,
      ],
    }))
    return issue
  }, [])

  const updateIssue = useCallback((id: string, patch: Partial<Issue>) => {
    setDb((cur) => ({
      ...cur,
      issues: cur.issues.map((i) => {
        if (i.id !== id) return i
        const next = { ...i, ...patch, updatedAt: new Date().toISOString() }
        if (patch.statusId) {
          const cat = cur.workflow.statuses.find((s) => s.id === patch.statusId)?.category
          next.completedAt = cat === 'done' ? i.completedAt ?? new Date().toISOString() : null
        }
        return next
      }),
    }))
  }, [])

  const markNotificationsRead = useCallback((ids?: string[]) => {
    setDb((cur) => ({
      ...cur,
      notifications: cur.notifications.map((n) => (!ids || ids.includes(n.id) ? { ...n, read: true } : n)),
    }))
  }, [])

  const reset = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY)
    setDb(createSeed())
  }, [])

  const me = lk.member.get(db.currentUserId)!

  const value = useMemo<StoreValue>(
    () => ({ db, lk, me, mutate, createIssue, updateIssue, markNotificationsRead, reset }),
    [db, lk, me, mutate, createIssue, updateIssue, markNotificationsRead, reset],
  )
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export function useStore() {
  const ctx = useContext(StoreContext)
  if (!ctx) throw new Error('useStore must be used inside <StoreProvider>')
  return ctx
}
