// Domain model for the prototype. Shapes are intentionally close to what a real
// SprintIQ API could return, so screens can later be ported to apps/web.

export type ID = string
export type ISODate = string

/** Role id. Built-in ids are 'Owner' | 'Admin' | 'Member' | 'Viewer'; custom roles get generated ids. */
export type Role = string
export type Presence = 'online' | 'away' | 'offline'

export interface Member {
  id: ID
  name: string
  email: string
  title: string
  role: Role
  color: string
  presence: Presence
  timezone: string
  capacity: number // story points per sprint
  joinedAt: ISODate
}

export interface Workspace {
  id: ID
  name: string
  plan: 'Free' | 'Team' | 'Business'
  color: string
}

export type ProjectHealth = 'on-track' | 'at-risk' | 'off-track' | 'completed' | 'paused'
export type ProjectMethod = 'scrum' | 'kanban'

export interface Project {
  id: ID
  key: string
  name: string
  description: string
  color: string
  icon: string // lucide icon name, see design/ui/project-icon.tsx
  leadId: ID
  memberIds: ID[]
  health: ProjectHealth
  method: ProjectMethod
  category: string
  startDate: ISODate
  targetDate: ISODate
  createdAt: ISODate
  favorite: boolean
  /** Project-level role overrides: member id -> role id. Members not listed inherit their workspace role. */
  memberRoles: Record<ID, Role>
}

export type StatusCategory = 'backlog' | 'todo' | 'in_progress' | 'review' | 'done' | 'canceled'

export interface WorkflowStatus {
  id: ID
  name: string
  category: StatusCategory
  /** Explicit WIP limit for board columns; null = unlimited. */
  wipLimit: number | null
}

export interface Workflow {
  id: ID
  name: string
  statuses: WorkflowStatus[]
  /** Allowed moves: from status id -> to status ids. Missing key = any. */
  transitions: Record<ID, ID[]>
}

export type IssueType = 'epic' | 'story' | 'task' | 'bug' | 'subtask'
export type Priority = 'urgent' | 'high' | 'medium' | 'low' | 'none'

export interface Issue {
  id: ID
  key: string
  projectId: ID
  type: IssueType
  title: string
  description: string
  statusId: ID
  priority: Priority
  assigneeId: ID | null
  reporterId: ID
  sprintId: ID | null
  epicId: ID | null
  parentId: ID | null
  labels: string[]
  estimate: number | null
  /** Lower = higher in the backlog / board column. */
  rank: number
  startDate: ISODate | null
  dueDate: ISODate | null
  createdAt: ISODate
  updatedAt: ISODate
  completedAt: ISODate | null
}

export type SprintState = 'planned' | 'active' | 'completed'

export interface Sprint {
  id: ID
  projectId: ID
  name: string
  goal: string
  state: SprintState
  startDate: ISODate
  endDate: ISODate
  /** Points committed at sprint start (for velocity). */
  committedPoints: number | null
  completedAt: ISODate | null
}

export interface Milestone {
  id: ID
  projectId: ID
  name: string
  date: ISODate
  done: boolean
}

export interface Dependency {
  id: ID
  /** fromId must finish before toId can start. */
  fromId: ID
  toId: ID
}

export interface Comment {
  id: ID
  issueId: ID
  authorId: ID
  body: string
  createdAt: ISODate
}

export type ActivityVerb = 'created' | 'moved' | 'commented' | 'assigned' | 'completed' | 'started_sprint' | 'prioritized'

export interface Activity {
  id: ID
  actorId: ID
  verb: ActivityVerb
  issueId: ID | null
  projectId: ID
  detail: string
  createdAt: ISODate
}

export interface Notification {
  id: ID
  actorId: ID
  text: string
  issueId: ID | null
  createdAt: ISODate
  read: boolean
}

export interface Label {
  id: ID
  name: string
  color: string
}

export type Permission =
  | 'project.create'
  | 'project.delete'
  | 'issue.create'
  | 'issue.edit'
  | 'issue.delete'
  | 'sprint.manage'
  | 'member.invite'
  | 'member.manage'
  | 'workflow.edit'
  | 'settings.billing'

export interface RoleDef {
  id: Role
  name: string
  description: string
  color: string
  permissions: Permission[]
  /** Built-in roles can't be renamed or deleted. */
  builtIn: boolean
}

export interface DB {
  version: number
  seededAt: ISODate
  currentUserId: ID
  workspaceId: ID
  workspaces: Workspace[]
  members: Member[]
  projects: Project[]
  workflow: Workflow
  issues: Issue[]
  sprints: Sprint[]
  milestones: Milestone[]
  dependencies: Dependency[]
  comments: Comment[]
  activity: Activity[]
  notifications: Notification[]
  labels: Label[]
  roles: RoleDef[]
}
