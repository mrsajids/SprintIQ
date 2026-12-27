/* eslint-disable react-refresh/only-export-components */
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { Avatar, Badge, IssueTypeIcon, PriorityIcon, StatusIcon } from '@/design/ui'
import type { ProjectHealth } from '@/features/projects'
import type { Issue } from '@/features/issues'

export function Page({ title, description, actions, children, className, toolbar }: {
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
  toolbar?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <div className={cn('mx-auto w-full max-w-[1440px] px-4 pb-10 pt-6 md:px-8', className)}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-fg">{title}</h1>
          {description && <p className="mt-1 text-[13px] text-fg-2">{description}</p>}
        </div>
        {actions && <div className="flex items-center gap-2">{actions}</div>}
      </div>
      {toolbar && <div className="mt-5 flex flex-wrap items-center gap-2">{toolbar}</div>}
      <div className="mt-5">{children}</div>
    </div>
  )
}

const HEALTH: Record<ProjectHealth, { label: string; tone: 'success' | 'warning' | 'danger' | 'primary' | 'neutral' }> = {
  ON_TRACK: { label: 'On track', tone: 'success' },
  AT_RISK: { label: 'At risk', tone: 'warning' },
  OFF_TRACK: { label: 'Off track', tone: 'danger' },
  COMPLETED: { label: 'Completed', tone: 'primary' },
  PAUSED: { label: 'Paused', tone: 'neutral' },
}

export function HealthBadge({ health }: { health: ProjectHealth }) {
  const h = HEALTH[health] ?? HEALTH.ON_TRACK
  return <Badge tone={h.tone} dot="currentColor">{h.label}</Badge>
}

export function LabelChip({ label }: { label: { name: string; color: string } }) {
  return (
    <span className="inline-flex h-5 items-center gap-1 rounded-full border border-line px-1.5 text-[11px] text-fg-2">
      <span className="size-1.5 rounded-full" style={{ background: label.color }} />
      {label.name}
    </span>
  )
}

export const formatDate = (value: string | null | undefined) =>
  value ? new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '—'

/** Dense list row used by the issues list (and later the backlog and dashboard). */
export function IssueRow({ issue, onOpen, active, showStatus = true, className }: {
  issue: Issue
  onOpen: (issue: Issue) => void
  active?: boolean
  showStatus?: boolean
  className?: string
}) {
  const finished = issue.statusCategory === 'DONE' || issue.statusCategory === 'CANCELED'
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpen(issue)}
      onKeyDown={(e) => e.key === 'Enter' && onOpen(issue)}
      className={cn(
        'group flex h-10 cursor-pointer items-center gap-3 border-b border-line px-3 text-[13px] transition-colors last:border-b-0 hover:bg-subtle/70',
        active && 'bg-primary-soft hover:bg-primary-soft',
        className,
      )}
    >
      <PriorityIcon priority={issue.priority} />
      <span className="w-[68px] shrink-0 font-mono text-[11.5px] text-fg-3">{issue.key}</span>
      {showStatus && <StatusIcon category={issue.statusCategory} color={issue.statusColor} />}
      <IssueTypeIcon type={issue.type} size={14} />
      <span className={cn('min-w-0 flex-1 truncate text-fg', finished && 'text-fg-2', issue.statusCategory === 'CANCELED' && 'line-through')}>
        {issue.parent && <span className="mr-1.5 text-fg-3">{issue.parent.key} ›</span>}
        {issue.title}
      </span>
      <span className="hidden items-center gap-1 lg:flex">{issue.labels.slice(0, 2).map((l) => <LabelChip key={l.id} label={l} />)}</span>
      {issue.estimate != null && (
        <span className="hidden h-5 min-w-5 items-center justify-center rounded-full bg-subtle px-1.5 text-[11px] font-medium text-fg-2 tabular sm:inline-flex">{issue.estimate}</span>
      )}
      <Avatar member={issue.assignee} size="md" tooltip />
    </div>
  )
}
