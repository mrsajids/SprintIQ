// Pure derived-data helpers shared by screens.
import type { DB, Issue, Sprint, StatusCategory } from '@/mock/types'

export function categoryOf(db: DB, issue: Issue): StatusCategory {
  return db.workflow.statuses.find((s) => s.id === issue.statusId)?.category ?? 'todo'
}

export function isDone(db: DB, issue: Issue) {
  const c = categoryOf(db, issue)
  return c === 'done' || c === 'canceled'
}

export function activeSprint(db: DB, projectId: string): Sprint | undefined {
  return db.sprints.find((s) => s.projectId === projectId && s.state === 'active')
}

export function sprintStats(db: DB, sprint: Sprint) {
  const items = db.issues.filter((i) => i.sprintId === sprint.id && i.type !== 'epic' && i.type !== 'subtask')
  const total = items.reduce((s, i) => s + (i.estimate ?? 0), 0)
  const done = items.filter((i) => isDone(db, i)).reduce((s, i) => s + (i.estimate ?? 0), 0)
  const start = new Date(sprint.startDate).getTime()
  const end = new Date(sprint.endDate).getTime()
  const elapsed = Math.min(1, Math.max(0, (Date.now() - start) / (end - start)))
  const daysLeft = Math.max(0, Math.ceil((end - Date.now()) / 86_400_000))
  return { count: items.length, total, done, pct: total ? done / total : 0, elapsed, daysLeft }
}

export function projectProgress(db: DB, projectId: string) {
  const items = db.issues.filter((i) => i.projectId === projectId && i.type !== 'epic')
  const done = items.filter((i) => isDone(db, i)).length
  return { total: items.length, done, pct: items.length ? done / items.length : 0 }
}
