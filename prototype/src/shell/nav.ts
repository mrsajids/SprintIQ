import {
  ChartGantt, ChartLine, UserCog, CircleDot, Columns3, FolderKanban, IterationCw, LayoutGrid, ListOrdered, Settings, Users, type LucideIcon,
} from 'lucide-react'

export interface NavEntry {
  id: string
  label: string
  icon: LucideIcon
  /** Route; `:key` is replaced with the current project key. */
  to: string
  /** "G then X" navigation chord. */
  chord?: string
  step: number
  description: string
}

export const MAIN_NAV: NavEntry[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutGrid, to: '/dashboard', chord: 'D', step: 4, description: 'Project overview, my work, workload and analytics.' },
  { id: 'issues', label: 'Issues', icon: CircleDot, to: '/issues', chord: 'I', step: 3, description: 'Every task, bug, story, epic and subtask with powerful filters.' },
  { id: 'projects', label: 'Projects', icon: FolderKanban, to: '/projects', chord: 'P', step: 3, description: 'Project portfolio, creation and project details.' },
]

export const PROJECT_NAV: NavEntry[] = [
  { id: 'board', label: 'Board', icon: Columns3, to: '/p/:key/board', chord: 'B', step: 2, description: 'Drag-and-drop Scrum board for the active sprint.' },
  { id: 'backlog', label: 'Backlog', icon: ListOrdered, to: '/p/:key/backlog', chord: 'L', step: 2, description: 'Prioritise work and plan upcoming sprints.' },
  { id: 'sprints', label: 'Sprints', icon: IterationCw, to: '/p/:key/sprints', chord: 'S', step: 2, description: 'Create, start and complete sprints.' },
  { id: 'timeline', label: 'Timeline', icon: ChartGantt, to: '/p/:key/timeline', chord: 'T', step: 4, description: 'Gantt chart with milestones and dependencies.' },
  { id: 'members', label: 'Members', icon: UserCog, to: '/p/:key/members', step: 5, description: 'Project members and project roles.' },
  { id: 'reports', label: 'Reports', icon: ChartLine, to: '/p/:key/reports', chord: 'R', step: 4, description: 'Burndown, velocity and project progress.' },
]

export const WORKSPACE_NAV: NavEntry[] = [
  { id: 'team', label: 'Team', icon: Users, to: '/team', chord: 'M', step: 5, description: 'Members, roles, capacity and assignments.' },
  { id: 'settings', label: 'Settings', icon: Settings, to: '/settings', chord: ',', step: 5, description: 'Custom workflows, statuses and permissions.' },
]

export const ALL_NAV = [...MAIN_NAV, ...PROJECT_NAV, ...WORKSPACE_NAV]

export const resolveTo = (entry: NavEntry, projectKey: string) => entry.to.replace(':key', projectKey)
