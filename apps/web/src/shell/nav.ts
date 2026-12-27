import {
  ChartGantt, ChartLine, CircleDot, Columns3, FolderKanban, IterationCw, LayoutGrid, ListOrdered, Settings, UserCog, Users, type LucideIcon,
} from 'lucide-react'

export interface NavEntry {
  id: string
  label: string
  icon: LucideIcon
  /** Route; `:key` is replaced with the current project key. */
  to: string
  /** Phase of the plan that builds this screen. */
  phase: number
  description: string
}

export const MAIN_NAV: NavEntry[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutGrid, to: '/dashboard', phase: 6, description: 'Project overview, my work, workload and analytics.' },
  { id: 'issues', label: 'Issues', icon: CircleDot, to: '/issues', phase: 3, description: 'Every task, bug, story, epic and subtask with filters.' },
  { id: 'projects', label: 'Projects', icon: FolderKanban, to: '/projects', phase: 3, description: 'Project portfolio, creation and project details.' },
]

export const PROJECT_NAV: NavEntry[] = [
  { id: 'board', label: 'Board', icon: Columns3, to: '/p/:key/board', phase: 4, description: 'Drag-and-drop board for the active sprint.' },
  { id: 'backlog', label: 'Backlog', icon: ListOrdered, to: '/p/:key/backlog', phase: 4, description: 'Prioritise work and plan upcoming sprints.' },
  { id: 'sprints', label: 'Sprints', icon: IterationCw, to: '/p/:key/sprints', phase: 4, description: 'Create, start and complete sprints.' },
  { id: 'timeline', label: 'Timeline', icon: ChartGantt, to: '/p/:key/timeline', phase: 6, description: 'Gantt chart with milestones and dependencies.' },
  { id: 'members', label: 'Members', icon: UserCog, to: '/p/:key/members', phase: 5, description: 'Project members and project roles.' },
  { id: 'reports', label: 'Reports', icon: ChartLine, to: '/p/:key/reports', phase: 6, description: 'Burndown, velocity and project progress.' },
]

export const WORKSPACE_NAV: NavEntry[] = [
  { id: 'team', label: 'Team', icon: Users, to: '/team', phase: 5, description: 'Members, roles, capacity and assignments.' },
  { id: 'settings', label: 'Settings', icon: Settings, to: '/settings', phase: 7, description: 'Workflows, statuses, issue types and permissions.' },
]

export const ALL_NAV = [...MAIN_NAV, ...PROJECT_NAV, ...WORKSPACE_NAV]

export const resolveTo = (entry: NavEntry, projectKey: string | undefined) =>
  projectKey ? entry.to.replace(':key', projectKey) : '/projects'
