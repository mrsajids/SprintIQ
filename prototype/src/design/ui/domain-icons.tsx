// Visual vocabulary for issues: type, priority, status, and project icons.
import {
  Bookmark, Box, Briefcase, Bug, Check, Code2, CornerDownRight, CreditCard, Database, Globe, LayoutDashboard, Megaphone, Palette,
  Rocket, Shield, Smartphone, Zap, type LucideIcon,
} from 'lucide-react'
import type { IssueType, Priority, StatusCategory } from '@/mock/types'
import { cn } from '@/lib/utils'

export const TYPE_META: Record<IssueType, { label: string; icon: LucideIcon; color: string }> = {
  epic: { label: 'Epic', icon: Zap, color: 'var(--type-epic)' },
  story: { label: 'Story', icon: Bookmark, color: 'var(--type-story)' },
  task: { label: 'Task', icon: Check, color: 'var(--type-task)' },
  bug: { label: 'Bug', icon: Bug, color: 'var(--type-bug)' },
  subtask: { label: 'Subtask', icon: CornerDownRight, color: 'var(--type-subtask)' },
}

export function IssueTypeIcon({ type, className, size = 16 }: { type: IssueType; className?: string; size?: number }) {
  const { icon: Icon, color, label } = TYPE_META[type]
  return (
    <span
      title={label}
      className={cn('inline-flex shrink-0 items-center justify-center rounded-[4px] text-white', className)}
      style={{ background: color, width: size, height: size }}
    >
      <Icon strokeWidth={2.75} style={{ width: size * 0.66, height: size * 0.66 }} fill={type === 'story' || type === 'epic' ? 'currentColor' : 'none'} />
    </span>
  )
}

export const PRIORITY_META: Record<Priority, { label: string; color: string; order: number }> = {
  urgent: { label: 'Urgent', color: 'var(--prio-urgent)', order: 0 },
  high: { label: 'High', color: 'var(--prio-high)', order: 1 },
  medium: { label: 'Medium', color: 'var(--prio-medium)', order: 2 },
  low: { label: 'Low', color: 'var(--prio-low)', order: 3 },
  none: { label: 'No priority', color: 'var(--fg-3)', order: 4 },
}

export function PriorityIcon({ priority, className }: { priority: Priority; className?: string }) {
  const color = PRIORITY_META[priority].color
  if (priority === 'urgent') {
    return (
      <svg viewBox="0 0 16 16" className={cn('size-4 shrink-0', className)} aria-label="Urgent priority">
        <rect x="1.5" y="1.5" width="13" height="13" rx="3" fill={color} />
        <rect x="7.1" y="4" width="1.8" height="5.2" rx="0.9" fill="white" />
        <circle cx="8" cy="11.4" r="1.05" fill="white" />
      </svg>
    )
  }
  if (priority === 'none') {
    return (
      <svg viewBox="0 0 16 16" className={cn('size-4 shrink-0', className)} aria-label="No priority" fill={color}>
        <rect x="2" y="7.25" width="3" height="1.5" rx="0.75" />
        <rect x="6.5" y="7.25" width="3" height="1.5" rx="0.75" />
        <rect x="11" y="7.25" width="3" height="1.5" rx="0.75" />
      </svg>
    )
  }
  const level = { high: 3, medium: 2, low: 1 }[priority]
  return (
    <svg viewBox="0 0 16 16" className={cn('size-4 shrink-0', className)} aria-label={`${PRIORITY_META[priority].label} priority`}>
      {[6, 9.5, 13].map((h, i) => (
        <rect key={i} x={2 + i * 4.5} y={14 - h} width="3" height={h} rx="1" fill={i < level ? color : 'var(--muted)'} />
      ))}
    </svg>
  )
}

export const STATUS_COLOR: Record<StatusCategory, string> = {
  backlog: 'var(--st-backlog)',
  todo: 'var(--st-todo)',
  in_progress: 'var(--st-progress)',
  review: 'var(--st-review)',
  done: 'var(--st-done)',
  canceled: 'var(--st-canceled)',
}

export function StatusIcon({ category, className }: { category: StatusCategory; className?: string }) {
  const color = STATUS_COLOR[category]
  const cls = cn('size-3.5 shrink-0', className)
  if (category === 'done') {
    return (
      <svg viewBox="0 0 14 14" className={cls} aria-label="Done">
        <circle cx="7" cy="7" r="6.5" fill={color} />
        <path d="M4.2 7.2 6.1 9l3.7-3.8" stroke="white" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    )
  }
  if (category === 'canceled') {
    return (
      <svg viewBox="0 0 14 14" className={cls} aria-label="Canceled">
        <circle cx="7" cy="7" r="6.5" fill={color} />
        <path d="m4.9 4.9 4.2 4.2m0-4.2-4.2 4.2" stroke="white" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    )
  }
  const progress = { backlog: 0, todo: 0, in_progress: 0.5, review: 0.75 }[category]
  const r = 2.5
  const circ = 2 * Math.PI * r
  return (
    <svg viewBox="0 0 14 14" className={cls} aria-label={category}>
      <circle cx="7" cy="7" r="6" fill="none" stroke={color} strokeWidth="1.5" strokeDasharray={category === 'backlog' ? '1.6 1.6' : undefined} />
      {progress > 0 && (
        <circle
          cx="7" cy="7" r={r} fill="none" stroke={color} strokeWidth={r * 2}
          strokeDasharray={`${circ * progress} ${circ}`} transform="rotate(-90 7 7)"
        />
      )}
    </svg>
  )
}

export const PROJECT_ICONS: Record<string, LucideIcon> = {
  'layout-dashboard': LayoutDashboard, smartphone: Smartphone, 'credit-card': CreditCard, palette: Palette, database: Database, globe: Globe,
  rocket: Rocket, box: Box, code: Code2, briefcase: Briefcase, shield: Shield, megaphone: Megaphone,
}

export function ProjectIcon({ icon, color, size = 'md', className }: { icon: string; color: string; size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'; className?: string }) {
  const Icon = PROJECT_ICONS[icon] ?? Box
  const s = { xs: 'size-4 rounded-[4px] [&_svg]:size-2.5', sm: 'size-5 rounded-[5px] [&_svg]:size-3', md: 'size-6 rounded-md [&_svg]:size-3.5', lg: 'size-8 rounded-lg [&_svg]:size-4', xl: 'size-11 rounded-xl [&_svg]:size-5' }[size]
  return (
    <span
      className={cn('inline-flex shrink-0 items-center justify-center', s, className)}
      style={{ background: `color-mix(in oklab, ${color} 16%, transparent)`, color, boxShadow: `inset 0 0 0 1px color-mix(in oklab, ${color} 22%, transparent)` }}
    >
      <Icon strokeWidth={2.25} />
    </span>
  )
}
