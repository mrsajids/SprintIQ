import type { TaskStatus } from '../types'

export interface KanbanColumnConfig {
  status: TaskStatus
  label: string
  dotClass: string
  badgeClass: string
}

export const KANBAN_COLUMNS: KanbanColumnConfig[] = [
  {
    status: 'TODO',
    label: 'To Do',
    dotClass: 'bg-slate-400',
    badgeClass: 'bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/20',
  },
  {
    status: 'IN_PROGRESS',
    label: 'In Progress',
    dotClass: 'bg-blue-500',
    badgeClass: 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20',
  },
  {
    status: 'IN_REVIEW',
    label: 'In Review',
    dotClass: 'bg-amber-500',
    badgeClass: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20',
  },
  {
    status: 'DONE',
    label: 'Done',
    dotClass: 'bg-emerald-500',
    badgeClass: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
  },
]
