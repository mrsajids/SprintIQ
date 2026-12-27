import type { StatusCategory } from '@/design/ui'

export type ThemePreference = 'LIGHT' | 'DARK' | 'SYSTEM'
export type IssueViewMode = 'DRAWER' | 'MODAL' | 'PAGE' | 'SPLIT'

export interface Preferences {
  theme: ThemePreference
  issueView: IssueViewMode
  sidebarCollapsed: boolean
  lastWorkspaceId: string | null
  lastProjectId: string | null
}

export interface WorkflowStatus {
  id: string
  name: string
  category: StatusCategory
  color: string
  position: number
  wipLimit: number | null
  isInitial: boolean
}

export interface IssueTypeRow {
  id: string
  name: string
  icon: string
  color: string
  level: 'EPIC' | 'STANDARD' | 'SUBTASK'
  position: number
  isDefault: boolean
}

export interface PriorityRow {
  id: string
  name: string
  color: string
  icon: string | null
  position: number
  isDefault: boolean
}

export interface RoleRow {
  id: string
  systemKey: string | null
  name: string
  description: string | null
  color: string
  builtIn: boolean
  position: number
  permissions: string[]
}

export interface MemberRow {
  id: string
  name: string
  email: string
  title: string | null
  avatarColor: string | null
  roleId: string
  capacity: number
}

/** GET /workspaces/:id/config */
export interface WorkspaceConfig {
  workspace: {
    id: string
    name: string
    slug: string | null
    settings: { defaultSprintDays: number; weekStartsOn: number; timezone: string } | null
  }
  workflows: { id: string; name: string; isDefault: boolean; statuses: WorkflowStatus[] }[]
  issueTypes: IssueTypeRow[]
  priorities: PriorityRow[]
  labels: { id: string; name: string; color: string }[]
  roles: RoleRow[]
  members: MemberRow[]
}
