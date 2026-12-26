import { useState, type ReactNode } from 'react'
import { useParams } from 'react-router-dom'
import { cn } from '@/lib/utils'
import { useStore } from '@/store/store'
import { useUi } from '@/store/ui'
import type { Issue, ProjectHealth } from '@/mock/types'
import { Avatar, Badge, IssueTypeIcon, PriorityIcon, StatusIcon } from '@/design/ui'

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

export function useRouteProject() {
  const { key } = useParams()
  const { db, lk } = useStore()
  return lk.projectByKey.get(key ?? '') ?? db.projects[0]
}

export const HEALTH: Record<ProjectHealth, { label: string; tone: 'success' | 'warning' | 'danger' | 'primary' | 'neutral' }> = {
  'on-track': { label: 'On track', tone: 'success' },
  'at-risk': { label: 'At risk', tone: 'warning' },
  'off-track': { label: 'Off track', tone: 'danger' },
  completed: { label: 'Completed', tone: 'primary' },
  paused: { label: 'Paused', tone: 'neutral' },
}

export function HealthBadge({ health }: { health: ProjectHealth }) {
  const h = HEALTH[health]
  return <Badge tone={h.tone} dot="currentColor">{h.label}</Badge>
}

export function LabelChip({ id }: { id: string }) {
  const { db } = useStore()
  const l = db.labels.find((x) => x.id === id)
  if (!l) return null
  return (
    <span className="inline-flex h-5 items-center gap-1 rounded-full border border-line px-1.5 text-[11px] text-fg-2">
      <span className="size-1.5 rounded-full" style={{ background: l.color }} />
      {l.name}
    </span>
  )
}

/** Dense list row used by Issues, Backlog and Dashboard. */
export function IssueRow({ issue, className, showStatus = true }: { issue: Issue; className?: string; showStatus?: boolean }) {
  const { lk } = useStore()
  const { openIssue, issueId } = useUi()
  const status = lk.status.get(issue.statusId)!
  return (
    <div role="button" tabIndex={0} onClick={() => openIssue(issue.id)} onKeyDown={(e) => e.key === 'Enter' && openIssue(issue.id)} className={cn('group flex h-10 cursor-pointer items-center gap-3 border-b border-line px-3 text-[13px] transition-colors last:border-b-0 hover:bg-subtle/70', issueId === issue.id && 'bg-primary-soft hover:bg-primary-soft', className)}>
      <PriorityIcon priority={issue.priority} />
      <span className="w-[68px] shrink-0 font-mono text-[11.5px] text-fg-3">{issue.key}</span>
      {showStatus && <StatusIcon category={status.category} />}
      <IssueTypeIcon type={issue.type} size={14} />
      <span className={cn('min-w-0 flex-1 truncate text-fg', status.category === 'done' && 'text-fg-2')}>{issue.title}</span>
      <span className="hidden items-center gap-1 lg:flex">{issue.labels.slice(0, 2).map((l) => <LabelChip key={l} id={l} />)}</span>
      {issue.estimate != null && (
        <span className="hidden h-5 min-w-5 items-center justify-center rounded-full bg-subtle px-1.5 text-[11px] font-medium text-fg-2 tabular sm:inline-flex">{issue.estimate}</span>
      )}
      <Avatar member={issue.assigneeId ? lk.member.get(issue.assigneeId) : null} size="md" tooltip />
    </div>
  )
}

/* --------------------------------- Charts --------------------------------- */
// Hand-built SVG charts. One or two series max: brand indigo for the measured value,
// neutral gray for reference values (ideal line, committed points). Legends + hover tooltips.

export function Legend({ items }: { items: { label: string; color: string; dashed?: boolean }[] }) {
  return (
    <div className="flex flex-wrap items-center gap-4 text-xs text-fg-2">
      {items.map((i) => (
        <span key={i.label} className="flex items-center gap-1.5">
          {i.dashed ? (
            <span className="h-0 w-3.5 border-t-2 border-dashed" style={{ borderColor: i.color }} />
          ) : (
            <span className="size-2.5 rounded-[3px]" style={{ background: i.color }} />
          )}
          {i.label}
        </span>
      ))}
    </div>
  )
}

function ChartTip({ x, y, children }: { x: number | string; y: number; children: ReactNode }) {
  return (
    <div
      className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-md border border-line bg-raised px-2 py-1 text-xs text-fg shadow-lg"
      style={{ left: x, top: y - 8 }}
    >
      {children}
    </div>
  )
}

/** Vertical bars. `series` of 1–2 values per category (grouped). */
export function BarChart({ data, series, height = 180, width = 600 }: {
  data: { label: string; values: number[] }[]
  series: { label: string; color: string }[]
  height?: number
  width?: number
}) {
  const [hover, setHover] = useState<number | null>(null)
  const W = width
  const H = height
  const pad = { l: 28, r: 8, t: 10, b: 22 }
  const max = Math.max(1, ...data.flatMap((d) => d.values))
  const nice = Math.ceil(max / 5) * 5
  const iw = W - pad.l - pad.r
  const ih = H - pad.t - pad.b
  const band = iw / data.length
  const gap = 2
  const bw = Math.min(28, (band * 0.62 - gap * (series.length - 1)) / series.length)
  const ticks = [0, nice / 2, nice]
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full overflow-visible" onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => {
          const y = pad.t + ih - (t / nice) * ih
          return (
            <g key={t}>
              <line x1={pad.l} x2={W - pad.r} y1={y} y2={y} stroke="var(--line)" strokeDasharray={t === 0 ? undefined : '2 3'} />
              <text x={pad.l - 6} y={y + 3} textAnchor="end" className="fill-fg-3 text-[10px] tabular">{t}</text>
            </g>
          )
        })}
        {data.map((d, i) => {
          const gx = pad.l + i * band + (band - (bw * series.length + gap * (series.length - 1))) / 2
          return (
            <g key={d.label} onMouseEnter={() => setHover(i)}>
              <rect x={pad.l + i * band} y={pad.t} width={band} height={ih} fill={hover === i ? 'var(--subtle)' : 'transparent'} />
              {d.values.map((v, si) => {
                const h = (v / nice) * ih
                const x = gx + si * (bw + gap)
                const y = pad.t + ih - h
                const r = Math.min(4, bw / 2, h)
                return (
                  <path
                    key={si}
                    d={`M${x},${pad.t + ih} V${y + r} Q${x},${y} ${x + r},${y} H${x + bw - r} Q${x + bw},${y} ${x + bw},${y + r} V${pad.t + ih} Z`}
                    fill={series[si].color}
                    className="transition-opacity duration-150"
                    opacity={hover === null || hover === i ? 1 : 0.45}
                  />
                )
              })}
              <text x={pad.l + i * band + band / 2} y={H - 6} textAnchor="middle" className="fill-fg-3 text-[10px]">{d.label}</text>
            </g>
          )
        })}
      </svg>
      {hover !== null && (
        <ChartTip x={`${((pad.l + hover * band + band / 2) / W) * 100}%`} y={0}>
          <div className="mb-0.5 font-medium">{data[hover].label}</div>
          {series.map((s, si) => (
            <div key={s.label} className="flex items-center gap-1.5 text-fg-2">
              <span className="size-2 rounded-[2px]" style={{ background: s.color }} />
              {s.label}: <span className="font-medium text-fg tabular">{data[hover].values[si]}</span>
            </div>
          ))}
        </ChartTip>
      )}
    </div>
  )
}

/** Burndown: remaining points per day vs. ideal line, with crosshair tooltip. */
export function BurndownChart({ days, height = 220 }: {
  days: { label: string; ideal: number; remaining: number | null }[]
  height?: number
}) {
  const [hover, setHover] = useState<number | null>(null)
  const W = 640
  const H = height
  const pad = { l: 30, r: 12, t: 12, b: 24 }
  const max = Math.max(1, ...days.map((d) => Math.max(d.ideal, d.remaining ?? 0)))
  const iw = W - pad.l - pad.r
  const ih = H - pad.t - pad.b
  const x = (i: number) => pad.l + (i / Math.max(1, days.length - 1)) * iw
  const y = (v: number) => pad.t + ih - (v / max) * ih
  const actual = days.map((d, i) => (d.remaining == null ? null : [x(i), y(d.remaining)] as const)).filter(Boolean) as (readonly [number, number])[]
  const line = actual.map((p, i) => `${i ? 'L' : 'M'}${p[0]},${p[1]}`).join(' ')
  const area = actual.length ? `${line} L${actual.at(-1)![0]},${pad.t + ih} L${actual[0][0]},${pad.t + ih} Z` : ''
  const ticks = [0, Math.round(max / 2), Math.round(max)]
  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="block h-auto w-full overflow-visible"
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          const px = ((e.clientX - r.left) / r.width) * W
          setHover(Math.max(0, Math.min(days.length - 1, Math.round(((px - pad.l) / iw) * (days.length - 1)))))
        }}
        onMouseLeave={() => setHover(null)}
      >
        <defs>
          <linearGradient id="bd-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.18" />
            <stop offset="100%" stopColor="var(--primary)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeDasharray={t === 0 ? undefined : '2 3'} />
            <text x={pad.l - 6} y={y(t) + 3} textAnchor="end" className="fill-fg-3 text-[10px] tabular">{t}</text>
          </g>
        ))}
        {days.map((d, i) => (i % 2 === 0 || i === days.length - 1) && (
          <text key={i} x={x(i)} y={H - 6} textAnchor="middle" className="fill-fg-3 text-[10px]">{d.label}</text>
        ))}
        <line x1={x(0)} y1={y(days[0]?.ideal ?? 0)} x2={x(days.length - 1)} y2={y(0)} stroke="var(--fg-3)" strokeWidth="1.5" strokeDasharray="5 4" />
        <path d={area} fill="url(#bd-fill)" />
        <path d={line} fill="none" stroke="var(--primary)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        {actual.length > 0 && <circle cx={actual.at(-1)![0]} cy={actual.at(-1)![1]} r="4" fill="var(--primary)" stroke="var(--surface)" strokeWidth="2" />}
        {hover !== null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={pad.t + ih} stroke="var(--line-strong)" />
            {days[hover].remaining != null && <circle cx={x(hover)} cy={y(days[hover].remaining!)} r="4" fill="var(--primary)" stroke="var(--surface)" strokeWidth="2" />}
          </g>
        )}
      </svg>
      {hover !== null && (
        <ChartTip x={`${(x(hover) / W) * 100}%`} y={0}>
          <div className="mb-0.5 font-medium">{days[hover].label}</div>
          <div className="text-fg-2">Remaining: <span className="font-medium text-fg tabular">{days[hover].remaining ?? '—'}</span> pts</div>
          <div className="text-fg-2">Ideal: <span className="font-medium text-fg tabular">{Math.round(days[hover].ideal)}</span> pts</div>
        </ChartTip>
      )}
    </div>
  )
}
