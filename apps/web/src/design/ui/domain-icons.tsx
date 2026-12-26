/* eslint-disable react-refresh/only-export-components */
// Visual vocabulary for issues: type, priority, status, and project icons.
// Types, priorities and statuses are database rows: the icon name and colour
// come from the row, so renamed or custom ones render without code changes.
import {
   Bookmark, Box, Briefcase, Bug, Check, CheckSquare, Circle, Code2, CornerDownRight, CreditCard, Database, Flag, Globe,
  LayoutDashboard, ListTree, Megaphone, Palette, Rocket, Shield, Smartphone, Star, Zap, type LucideIcon,
} from 'lucide-react'
import { cn } from '@/lib/utils'

export type StatusCategory = 'BACKLOG' | 'TODO' | 'IN_PROGRESS' | 'REVIEW' | 'DONE' | 'CANCELED'

/** Icon names an issue type may use (IssueType.icon). Unknown names fall back to a circle. */
export const TYPE_ICONS: Record<string, LucideIcon> = {
  zap: Zap, bookmark: Bookmark, 'check-square': CheckSquare, check: Check, bug: Bug, 'list-tree': ListTree,
  'corner-down-right': CornerDownRight, star: Star, flag: Flag, circle: Circle, rocket: Rocket, shield: Shield,
}
const FILLED = new Set(['zap', 'bookmark', 'star', 'flag'])

export interface IssueTypeLike { name: string; icon: string; color: string }

export function IssueTypeIcon({ type, className, size = 16 }: { type: IssueTypeLike; className?: string; size?: number }) {
  const Icon = TYPE_ICONS[type.icon] ?? Circle
  return (
    <span
      title={type.name}
      className={cn('inline-flex shrink-0 items-center justify-center rounded-[4px] text-white', className)}
      style={{ background: type.color, width: size, height: size }}
    >
      <Icon strokeWidth={2.75} style={{ width: size * 0.66, height: size * 0.66 }} fill={FILLED.has(type.icon) ? 'currentColor' : 'none'} />
    </span>
  )
}

export interface PriorityLike { name: string; color: string; icon?: string | null }

const PRIORITY_BARS: Record<string, number> = { 'signal-high': 3, 'signal-medium': 2, 'signal-low': 1 }

/** null = no priority. `alert-octagon` draws the urgent badge; `signal-*` draws 1-3 bars. */
export function PriorityIcon({ priority, className }: { priority: PriorityLike | null | undefined; className?: string }) {
  const cls = cn('size-4 shrink-0', className)
  if (!priority) {
    return (
      <svg viewBox="0 0 16 16" className={cls} aria-label="No priority" fill="var(--fg-3)">
        <rect x="2" y="7.25" width="3" height="1.5" rx="0.75" />
        <rect x="6.5" y="7.25" width="3" height="1.5" rx="0.75" />
        <rect x="11" y="7.25" width="3" height="1.5" rx="0.75" />
      </svg>
    )
  }
  const { color, name, icon } = priority
  if (icon === 'alert-octagon') {
    return (
      <svg viewBox="0 0 16 16" className={cls} aria-label={`${name} priority`}>
        <rect x="1.5" y="1.5" width="13" height="13" rx="3" fill={color} />
        <rect x="7.1" y="4" width="1.8" height="5.2" rx="0.9" fill="white" />
        <circle cx="8" cy="11.4" r="1.05" fill="white" />
      </svg>
    )
  }
  const level = PRIORITY_BARS[icon ?? ''] ?? 2
  return (
    <svg viewBox="0 0 16 16" className={cls} aria-label={`${name} priority`}>
      {[6, 9.5, 13].map((h, i) => (
        <rect key={i} x={2 + i * 4.5} y={14 - h} width="3" height={h} rx="1" fill={i < level ? color : 'var(--muted)'} />
      ))}
    </svg>
  )
}

/** Fallback colours when a status row has none. */
export const STATUS_COLOR: Record<StatusCategory, string> = {
  BACKLOG: 'var(--st-backlog)',
  TODO: 'var(--st-todo)',
  IN_PROGRESS: 'var(--st-progress)',
  REVIEW: 'var(--st-review)',
  DONE: 'var(--st-done)',
  CANCELED: 'var(--st-canceled)',
}

export function StatusIcon({ category, color: colorProp, className }: { category: StatusCategory; color?: string; className?: string }) {
  const color = colorProp ?? STATUS_COLOR[category]
  const cls = cn('size-3.5 shrink-0', className)
  if (category === 'DONE') {
    return (
      <svg viewBox="0 0 14 14" className={cls} aria-label="Done">
        <circle cx="7" cy="7" r="6.5" fill={color} />
        <path d="M4.2 7.2 6.1 9l3.7-3.8" stroke="white" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    )
  }
  if (category === 'CANCELED') {
    return (
      <svg viewBox="0 0 14 14" className={cls} aria-label="Canceled">
        <circle cx="7" cy="7" r="6.5" fill={color} />
        <path d="m4.9 4.9 4.2 4.2m0-4.2-4.2 4.2" stroke="white" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    )
  }
  const progress = ({ BACKLOG: 0, TODO: 0, IN_PROGRESS: 0.5, REVIEW: 0.75 } as Record<string, number>)[category] ?? 0
  const r = 2.5
  const circ = 2 * Math.PI * r
  return (
    <svg viewBox="0 0 14 14" className={cls} aria-label={category}>
      <circle cx="7" cy="7" r="6" fill="none" stroke={color} strokeWidth="1.5" strokeDasharray={category === 'BACKLOG' ? '1.6 1.6' : undefined} />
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
