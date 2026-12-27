import type { StatusCategory } from '@/design/ui'

export interface IssueRef { id: string; number: number; title: string; key: string }
export interface Person { id: string; name: string; avatarColor: string | null }

/** An issue as the Phase 3 API returns it in lists. */
export interface Issue {
  id: string
  key: string
  number: number
  title: string
  description: string | null
  estimate: number | null
  rank: string
  startDate: string | null
  dueDate: string | null
  completedAt: string | null
  projectId: string
  sprintId: string | null
  parentId: string | null
  epicId: string | null
  statusId: string
  statusName: string
  statusCategory: StatusCategory
  statusColor: string
  type: { id: string; name: string; icon: string; color: string; level: 'EPIC' | 'STANDARD' | 'SUBTASK' }
  priority: { id: string; name: string; color: string; icon: string | null } | null
  assignee: Person | null
  labels: { id: string; name: string; color: string }[]
  parent: IssueRef | null
  epic: IssueRef | null
  subtaskCount: number
  commentCount: number
  createdAt: string
  updatedAt: string
}

export interface IssuePage { items: Issue[]; total: number; nextCursor: string | null }

export interface IssueFilters {
  projectId?: string[]
  typeId?: string[]
  priorityId?: string[]
  assigneeId?: string[]
  labelId?: string[]
  statusCategory?: string[]
  /** A sprint id, or `none` for the backlog. */
  sprintId?: string
  /** `false` hides subtasks. */
  subtasks?: 'true' | 'false'
  q?: string
}

export interface CreateIssueInput {
  title: string
  description?: string | null
  typeId?: string
  statusId?: string
  priorityId?: string | null
  assigneeId?: string | null
  parentId?: string | null
  epicId?: string | null
  estimate?: number | null
  labelIds?: string[]
  sprintId?: string | null
}

/** GET /workspaces/:id/issues/:key and GET /tasks/:id */
export interface IssueDetail extends Issue {
  createdBy: Person
  sprint: { id: string; name: string; status: 'PLANNED' | 'ACTIVE' | 'COMPLETED' } | null
  subtasks: Issue[]
  children: Issue[]
}

export interface Comment {
  id: string
  taskId: string
  body: string
  editedAt: string | null
  createdAt: string
  author: Person
}

export interface ActivityRow {
  id: string
  action: 'CREATED' | 'UPDATED' | 'STATUS_CHANGED' | 'ASSIGNED' | 'COMMENTED' | 'MOVED_TO_SPRINT' | 'DELETED' | string
  field: string | null
  fromValue: string | null
  toValue: string | null
  createdAt: string
  actor: Person
}

export interface SprintRow { id: string; name: string; status: 'PLANNED' | 'ACTIVE' | 'COMPLETED' }

/** GET /projects/:id/sprints (with stats). Points count top-level issues only. */
export interface Sprint extends SprintRow {
  goal: string | null
  startDate: string | null
  endDate: string | null
  completedAt: string | null
  committedPoints: number | null
  projectId: string
  issueCount: number
  doneCount: number
  points: number
  donePoints: number
}

export interface MoveIssueInput {
  id: string
  statusId?: string
  sprintId?: string | null
  beforeId?: string | null
  afterId?: string | null
}

export interface MoveResult {
  issue: Issue
  warnings: { type: 'WIP_LIMIT'; statusId: string; statusName: string; limit: number; count: number }[]
  rebalanced: boolean
}

export type UpdateIssueInput = Partial<Omit<CreateIssueInput, 'title'>> & {
  title?: string
  sprintId?: string | null
  startDate?: string | null
  dueDate?: string | null
}
