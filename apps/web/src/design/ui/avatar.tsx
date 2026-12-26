import { cn, colorFor, initials } from '@/lib/utils'

/** Anyone shown as an avatar. `avatarColor` comes from the user's profile. */
export interface AvatarPerson {
  id: string
  name: string
  avatarColor?: string | null
  presence?: 'online' | 'away' | 'offline'
}
import { User } from 'lucide-react'
import { Tooltip } from './overlay'

const SIZES = {
  xs: 'size-4 text-[7.5px]',
  sm: 'size-5 text-[9px]',
  md: 'size-6 text-[10px]',
  lg: 'size-8 text-xs',
  xl: 'size-10 text-sm',
  '2xl': 'size-14 text-lg',
} as const

const DOT = { xs: 'size-1.5', sm: 'size-2', md: 'size-2', lg: 'size-2.5', xl: 'size-3', '2xl': 'size-3.5' } as const
const PRESENCE = { online: 'bg-success', away: 'bg-warning', offline: 'bg-fg-3' } as const

export function Avatar({ member, size = 'md', presence, className, tooltip }: {
  member: AvatarPerson | null | undefined
  size?: keyof typeof SIZES
  presence?: boolean
  className?: string
  tooltip?: boolean
}) {
  const color = member ? member.avatarColor || colorFor(member.id) : ''
  const node = member ? (
    <span
      className={cn('relative inline-flex shrink-0 select-none items-center justify-center rounded-full font-semibold text-white', SIZES[size], className)}
      style={{ background: `linear-gradient(135deg, ${color}, color-mix(in oklab, ${color} 70%, black))` }}
      aria-label={member.name}
    >
      {initials(member.name)}
      {presence && member.presence && (
        <span className={cn('absolute -bottom-px -right-px rounded-full ring-2 ring-surface', DOT[size], PRESENCE[member.presence])} />
      )}
    </span>
  ) : (
    <span
      className={cn('inline-flex shrink-0 items-center justify-center rounded-full border border-dashed border-line-strong text-fg-3', SIZES[size], className)}
      aria-label="Unassigned"
    >
      <User className="size-[60%]" />
    </span>
  )
  if (!tooltip) return node
  return <Tooltip content={member?.name ?? 'Unassigned'}>{node}</Tooltip>
}

export function AvatarStack({ members, max = 4, size = 'md' }: { members: AvatarPerson[]; max?: number; size?: keyof typeof SIZES }) {
  const shown = members.slice(0, max)
  const rest = members.length - shown.length
  return (
    <div className="flex items-center -space-x-1.5">
      {shown.map((m) => (
        <Avatar key={m.id} member={m} size={size} tooltip className="ring-2 ring-surface transition-transform hover:z-10 hover:-translate-y-0.5" />
      ))}
      {rest > 0 && (
        <span className={cn('inline-flex items-center justify-center rounded-full bg-muted font-semibold text-fg-2 ring-2 ring-surface', SIZES[size])}>+{rest}</span>
      )}
    </div>
  )
}
