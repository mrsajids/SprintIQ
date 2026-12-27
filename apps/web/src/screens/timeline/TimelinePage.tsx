import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { CalendarRange, Check, Diamond, Flag, Layers, SearchX, Trash2 } from 'lucide-react'
import { ApiError } from '@/api'
import { cn } from '@/lib/utils'
import {
  useMilestoneActions, useRescheduleIssue, useTimeline, type Milestone, type Timeline, type TimelineIssue,
} from '@/features/timeline'
import {
  Avatar, Button, Card, CardHeader, Dialog, DialogContent, EmptyState, Input, IssueTypeIcon, Skeleton, StatusIcon, Tabs, TabsList, TabsTrigger, Tooltip,
} from '@/design/ui'
import { useWorkspaceConfig } from '@/features/app-config'
import { useShell } from '@/shell/shell-context'
import { Page, formatDate } from '../common'

/* ---------------------------------- Dates --------------------------------- */

const DAY = 86_400_000
/** Dates are whole UTC days, as the date inputs store them. */
const toDay = (iso: string) => Math.floor(Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) / DAY)
const fromDay = (d: number) => new Date(d * DAY).toISOString().slice(0, 10)
const localToday = () => {
  const t = new Date()
  return Math.floor(Date.UTC(t.getFullYear(), t.getMonth(), t.getDate()) / DAY)
}
const dayDate = (d: number) => new Date(d * DAY)
const label = (d: number, opts: Intl.DateTimeFormatOptions) => dayDate(d).toLocaleDateString(undefined, { ...opts, timeZone: 'UTC' })
const shortDay = (d: number) => label(d, { month: 'short', day: 'numeric' })
const errorText = (e: unknown) => (e instanceof ApiError ? e.message : 'Something went wrong')

type Zoom = 'week' | 'month' | 'quarter'
const DAY_WIDTH: Record<Zoom, number> = { week: 36, month: 14, quarter: 5 }
const ROW = 36
const LEFT = 300
const HEADER = 48
const LANE = 52

/** An issue's span in days: a lone date becomes a one-day bar. */
function spanOf(i: { startDate: string | null; dueDate: string | null }): [number, number] | null {
  const s = i.startDate ? toDay(i.startDate) : null
  const e = i.dueDate ? toDay(i.dueDate) : null
  if (s === null && e === null) return null
  return [s ?? e!, Math.max(s ?? e!, e ?? s!)]
}

/* ---------------------------------- Rows ---------------------------------- */

type Row =
  | { kind: 'epic'; issue: TimelineIssue; span: [number, number] | null; own: boolean; count: number }
  | { kind: 'group'; title: string; count: number }
  | { kind: 'issue'; issue: TimelineIssue; span: [number, number]; nested: boolean }

function buildRows(t: Timeline) {
  const epics = t.issues.filter((i) => i.type.level === 'EPIC')
  const epicIds = new Set(epics.map((e) => e.id))
  const work = t.issues.filter((i) => i.type.level !== 'EPIC')
  const scheduled = work.filter((i) => spanOf(i))
  const rows: Row[] = []
  const unscheduled: TimelineIssue[] = work.filter((i) => !spanOf(i))

  for (const epic of epics) {
    const children = scheduled.filter((i) => i.epicId === epic.id)
    const own = spanOf(epic)
    if (!own && !children.length) { unscheduled.push(epic); continue }
    const spans = children.map((c) => spanOf(c)!)
    const span = own ?? [Math.min(...spans.map((s) => s[0])), Math.max(...spans.map((s) => s[1]))]
    rows.push({ kind: 'epic', issue: epic, span, own: !!own, count: children.length })
    for (const c of children) rows.push({ kind: 'issue', issue: c, span: spanOf(c)!, nested: true })
  }
  const loose = scheduled.filter((i) => !i.epicId || !epicIds.has(i.epicId))
  if (loose.length) {
    if (rows.length) rows.push({ kind: 'group', title: 'No epic', count: loose.length })
    for (const i of loose) rows.push({ kind: 'issue', issue: i, span: spanOf(i)!, nested: false })
  }
  return { rows, unscheduled }
}

/* --------------------------------- Header --------------------------------- */

function ticks(origin: number, days: number, zoom: Zoom, weekStart: number) {
  const top: { start: number; end: number; text: string }[] = []
  const bottom: { day: number; text: string }[] = []
  for (let d = origin; d < origin + days; d++) {
    const date = dayDate(d)
    const first = date.getUTCDate() === 1
    const quarterStart = first && date.getUTCMonth() % 3 === 0
    if (d === origin || (zoom === 'quarter' ? quarterStart : first)) {
      const text = zoom === 'quarter' ? `Q${Math.floor(date.getUTCMonth() / 3) + 1} ${date.getUTCFullYear()}` : label(d, { month: 'long', year: 'numeric' })
      if (top.length) top[top.length - 1].end = d
      top.push({ start: d, end: origin + days, text })
    }
    if (zoom === 'week') bottom.push({ day: d, text: String(date.getUTCDate()) })
    else if (zoom === 'month' && date.getUTCDay() === weekStart) bottom.push({ day: d, text: String(date.getUTCDate()) })
    else if (zoom === 'quarter' && first) bottom.push({ day: d, text: label(d, { month: 'short' }) })
  }
  return { top, bottom }
}

/* ---------------------------------- Chart --------------------------------- */

interface Drag { id: string; mode: 'move' | 'start' | 'end'; x: number; span: [number, number]; delta: number; moved: boolean }

function Gantt({ data, projectId, zoom, canEdit, onOpen, onMilestone, scrollRef, today }: {
  data: Timeline
  projectId: string
  zoom: Zoom
  canEdit: boolean
  onOpen: (key: string) => void
  onMilestone: (m: Milestone) => void
  scrollRef: React.RefObject<HTMLDivElement | null>
  today: number
}) {
  const { workspace } = useShell()
  const { data: config } = useWorkspaceConfig(workspace?.id)
  const weekStart = config?.workspace.settings?.weekStartsOn ?? 1
  const reschedule = useRescheduleIssue(workspace?.id, projectId)
  const { rows } = useMemo(() => buildRows(data), [data])
  const [drag, setDrag] = useState<Drag | null>(null)
  const [pending, setPending] = useState<Record<string, [number, number]>>({})
  const dw = DAY_WIDTH[zoom]

  // The visible range: every bar, milestone and sprint, plus today, padded.
  const points = [today, ...rows.flatMap((r) => (r.kind === 'group' || !r.span ? [] : r.span)), ...data.milestones.map((m) => toDay(m.date)),
    ...data.sprints.flatMap((s) => [toDay(s.startDate), toDay(s.endDate)])]
  let origin = Math.min(...points) - (zoom === 'quarter' ? 30 : 7)
  if (zoom !== 'quarter') origin -= (dayDate(origin).getUTCDay() - weekStart + 7) % 7 // the workspace's week start
  else origin -= dayDate(origin).getUTCDate() - 1 // the 1st
  const days = Math.max(Math.max(...points) + (zoom === 'quarter' ? 60 : 21) - origin, Math.ceil(1200 / dw))
  const W = days * dw
  const x = (d: number) => (d - origin) * dw
  const { top, bottom } = useMemo(() => ticks(origin, days, zoom, weekStart), [origin, days, zoom, weekStart])

  const spanFor = (id: string, span: [number, number]): [number, number] => {
    if (drag?.id === id) {
      const [s, e] = drag.span
      const d = drag.delta
      if (drag.mode === 'move') return [s + d, e + d]
      if (drag.mode === 'start') return [Math.min(s + d, e), e]
      return [s, Math.max(e + d, s)]
    }
    return pending[id] ?? span
  }

  const rowIndex = new Map<string, number>()
  rows.forEach((r, i) => r.kind !== 'group' && rowIndex.set(r.issue.id, i))
  const byId = new Map(data.issues.map((i) => [i.id, i]))
  const blockersOf = (id: string) => data.dependencies.filter((l) => l.blockedId === id).map((l) => byId.get(l.blockerId)?.key).filter(Boolean)

  const onDown = (e: React.PointerEvent<HTMLDivElement>, issue: TimelineIssue, span: [number, number], draggable: boolean) => {
    if (e.button !== 0) return
    if (!draggable) return
    const box = e.currentTarget.getBoundingClientRect()
    const off = e.clientX - box.left
    const edge = Math.min(8, box.width / 3)
    const mode = off < edge ? 'start' : off > box.width - edge ? 'end' : 'move'
    e.currentTarget.setPointerCapture(e.pointerId)
    setDrag({ id: issue.id, mode, x: e.clientX, span, delta: 0, moved: false })
  }
  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drag) return
    const dx = e.clientX - drag.x
    setDrag({ ...drag, delta: Math.round(dx / dw), moved: drag.moved || Math.abs(dx) > 3 })
  }
  const onUp = (issue: TimelineIssue) => {
    if (!drag) return
    const next = spanFor(issue.id, drag.span)
    const moved = drag.moved
    const mode = drag.mode
    setDrag(null)
    if (!moved) return onOpen(issue.key)
    if (next[0] === drag.span[0] && next[1] === drag.span[1]) return
    // A move keeps which dates the issue has; a resize sets both.
    const patch: { id: string; startDate?: string; dueDate?: string } = { id: issue.id }
    if (mode !== 'move' || issue.startDate) patch.startDate = fromDay(next[0])
    if (mode !== 'move' || issue.dueDate) patch.dueDate = fromDay(next[1])
    setPending((p) => ({ ...p, [issue.id]: next }))
    reschedule.mutate(patch, {
      onSuccess: () => toast.success(`${issue.key}: ${shortDay(next[0])} – ${shortDay(next[1])}`),
      onError: (err) => toast.error(errorText(err)),
      onSettled: () => setPending((p) => Object.fromEntries(Object.entries(p).filter(([id]) => id !== issue.id))),
    })
  }

  const bodyH = Math.max(rows.length, 1) * ROW
  const gridDays = bottom.map((b) => b.day)

  return (
    <div ref={scrollRef} className="relative max-h-[calc(100vh-240px)] min-h-[320px] overflow-auto rounded-xl border border-line bg-surface">
      <div className="relative" style={{ width: LEFT + W }}>
        {/* Header */}
        <div className="sticky top-0 z-30 flex border-b border-line bg-surface" style={{ height: HEADER }}>
          <div className="sticky left-0 z-10 flex shrink-0 items-end border-r border-line bg-surface px-3 pb-1.5 text-[11px] font-medium uppercase tracking-wide text-fg-3" style={{ width: LEFT }}>Issue</div>
          <div className="relative" style={{ width: W }}>
            {top.map((t) => (
              <div key={t.start} className="absolute top-0 flex h-6 items-center border-l border-line px-2 text-xs font-medium text-fg-2" style={{ left: x(t.start), width: (t.end - t.start) * dw }}>
                <span className="sticky left-[308px] truncate">{t.text}</span>
              </div>
            ))}
            {bottom.map((b) => (
              <div key={b.day} className={cn('absolute bottom-0 flex h-6 items-center text-[11px] tabular text-fg-3', zoom === 'week' ? 'justify-center' : 'pl-1')}
                style={{ left: x(b.day), width: zoom === 'week' ? dw : undefined }}>{b.text}</div>
            ))}
            <div className="absolute bottom-0 z-10 -translate-x-1/2 rounded bg-primary px-1.5 text-[10px] font-medium leading-4 text-primary-fg" style={{ left: x(today) + dw / 2, minWidth: zoom === 'week' ? 22 : undefined, textAlign: 'center', bottom: 4 }} aria-label="Today">{zoom === 'week' ? dayDate(today).getUTCDate() : 'Today'}</div>
          </div>
        </div>

        {/* Lane: sprints and milestones */}
        <div className="flex border-b border-line" style={{ height: LANE }}>
          <div className="sticky left-0 z-20 flex shrink-0 flex-col justify-center gap-1 border-r border-line bg-surface px-3 text-xs text-fg-3" style={{ width: LEFT }}>
            <span>Sprints</span><span>Milestones</span>
          </div>
          <div className="relative" style={{ width: W }}>
            {data.sprints.map((s) => (
              <Tooltip key={s.id} content={`${s.name} · ${formatDate(s.startDate)} – ${formatDate(s.endDate)} · ${s.status.toLowerCase()}`}>
                <div className={cn('absolute top-1.5 flex h-5 items-center truncate rounded-md border px-1.5 text-[11px]',
                  s.status === 'ACTIVE' ? 'border-primary/30 bg-primary-soft text-fg' : 'border-line bg-subtle text-fg-2')}
                  style={{ left: x(toDay(s.startDate)) + 1, width: Math.max(dw, (toDay(s.endDate) - toDay(s.startDate) + 1) * dw - 2) }}>
                  <span className="sticky truncate" style={{ left: LEFT + 6 }}>{s.name}</span>
                </div>
              </Tooltip>
            ))}
            {data.milestones.map((m) => {
              const cx = x(toDay(m.date)) + dw / 2
              return (
                <Tooltip key={m.id} content={`${m.name} · ${formatDate(m.date)}${m.completedAt ? ' · done' : ''}`}>
                  <button onClick={() => onMilestone(m)} className="absolute top-[30px] flex h-5 items-center gap-1 whitespace-nowrap text-[11px] text-fg-2 hover:text-fg"
                    style={{ left: cx - 6 }} aria-label={`Milestone ${m.name}`}>
                    <span className={cn('size-2.5 rotate-45 rounded-[2px] ring-2 ring-surface', m.completedAt ? 'bg-fg-3' : 'bg-primary')} />
                    {m.completedAt && <Check className="size-3 text-fg-3" />}
                    <span className={cn(m.completedAt && 'text-fg-3')}>{m.name}</span>
                  </button>
                </Tooltip>
              )
            })}
          </div>
        </div>

        {/* Body */}
        <div className="flex">
          <div className="sticky left-0 z-20 shrink-0 border-r border-line bg-surface" style={{ width: LEFT }}>
            {rows.map((r, i) => (
              <div key={i} className="flex items-center gap-2 border-b border-line/60 px-3 text-[13px]" style={{ height: ROW }}>
                {r.kind === 'group' && <span className="text-xs font-medium text-fg-3">{r.title} · {r.count}</span>}
                {r.kind === 'epic' && (
                  <button onClick={() => onOpen(r.issue.key)} className="flex min-w-0 items-center gap-2 text-left hover:text-fg">
                    <IssueTypeIcon type={r.issue.type} size={14} />
                    <span className="truncate font-semibold">{r.issue.title}</span>
                    <span className="shrink-0 text-xs text-fg-3">{r.count}</span>
                  </button>
                )}
                {r.kind === 'issue' && (
                  <button onClick={() => onOpen(r.issue.key)} className={cn('flex min-w-0 flex-1 items-center gap-2 text-left', r.nested && 'pl-5')}>
                    <StatusIcon category={r.issue.status.category} color={r.issue.status.color} />
                    <span className="w-14 shrink-0 font-mono text-[11px] text-fg-3">{r.issue.key}</span>
                    <span className="min-w-0 flex-1 truncate text-fg">{r.issue.title}</span>
                    {r.issue.assignee && <Avatar member={r.issue.assignee} size="xs" />}
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="relative" style={{ width: W, height: bodyH }} onPointerMove={onMove}>
            {zoom === 'week' && Array.from({ length: days }, (_, k) => origin + k).filter((d) => [0, 6].includes(dayDate(d).getUTCDay())).map((d) => (
              <div key={d} className="absolute inset-y-0 bg-subtle/60" style={{ left: x(d), width: dw }} />
            ))}
            {gridDays.map((d) => <div key={d} className="absolute inset-y-0 w-px bg-line/70" style={{ left: x(d) }} />)}
            {rows.map((_, i) => <div key={i} className="absolute inset-x-0 border-b border-line/60" style={{ top: i * ROW, height: ROW }} />)}
            {data.milestones.map((m) => (
              <div key={m.id} className="absolute inset-y-0 border-l border-dashed border-fg-3/50" style={{ left: x(toDay(m.date)) + dw / 2 }} />
            ))}
            <div data-today className="absolute inset-y-0 z-20 w-[1.5px] bg-primary" style={{ left: x(today) + dw / 2 }} />

            {/* Dependency arrows: blocker's end to the blocked issue's start. Dashed red when the blocked issue starts first. */}
            <svg className="pointer-events-none absolute inset-0 z-10" width={W} height={bodyH}>
              <defs>
                <marker id="arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0L8,4L0,8Z" fill="var(--fg-3)" /></marker>
                <marker id="arrow-bad" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0L8,4L0,8Z" fill="var(--danger)" /></marker>
              </defs>
              {data.dependencies.map((l) => {
                const a = rowIndex.get(l.blockerId), b = rowIndex.get(l.blockedId)
                const ra = a !== undefined ? rows[a] : null, rb = b !== undefined ? rows[b] : null
                if (!ra || !rb || ra.kind === 'group' || rb.kind === 'group' || !ra.span || !rb.span) return null
                const [, e1] = spanFor(ra.issue.id, ra.span)
                const [s2] = spanFor(rb.issue.id, rb.span)
                const x1 = x(e1 + 1), y1 = a! * ROW + ROW / 2, x2 = x(s2), y2 = b! * ROW + ROW / 2
                const bad = s2 <= e1
                const d = x2 - 12 >= x1
                  ? `M${x1},${y1}H${x1 + 6}V${y2}H${x2 - 1}`
                  : `M${x1},${y1}H${x1 + 6}V${(y1 + y2) / 2}H${x2 - 12}V${y2}H${x2 - 1}`
                return <path key={l.id} d={d} fill="none" stroke={bad ? 'var(--danger)' : 'var(--fg-3)'} strokeWidth={1.5} strokeDasharray={bad ? '4 3' : undefined}
                  markerEnd={`url(#${bad ? 'arrow-bad' : 'arrow'})`} />
              })}
            </svg>

            {/* Bars */}
            {rows.map((r, i) => {
              if (r.kind === 'group' || !r.span) return null
              const epic = r.kind === 'epic'
              const draggable = canEdit && (!epic || r.own)
              const [s, e] = spanFor(r.issue.id, r.span)
              const finished = r.issue.status.category === 'DONE' || r.issue.status.category === 'CANCELED'
              const h = epic ? 10 : 20
              const blockers = blockersOf(r.issue.id)
              const tip = (
                <div className="space-y-0.5">
                  <p className="font-medium">{r.issue.key} · {r.issue.title}</p>
                  <p className="text-fg-3">{shortDay(s)} – {shortDay(e)} · {e - s + 1} day{e === s ? '' : 's'}{epic && !r.own ? ' (from its issues)' : ''}</p>
                  <p className="text-fg-3">{r.issue.status.name}{r.issue.assignee ? ` · ${r.issue.assignee.name}` : ''}</p>
                  {blockers.length > 0 && <p className="text-fg-3">Blocked by {blockers.join(', ')}</p>}
                  {draggable && <p className="text-fg-3">Drag to move · drag an end to resize</p>}
                </div>
              )
              return (
                <div key={r.issue.id} className="absolute z-[15] flex items-center" style={{ top: i * ROW + (ROW - h) / 2, left: x(s), height: h }}>
                  <Tooltip content={tip} side="top" align="start" disabled={!!drag}>
                    <div
                      role="button"
                      tabIndex={0}
                      aria-label={`${r.issue.key} ${r.issue.title}, ${shortDay(s)} to ${shortDay(e)}`}
                      onKeyDown={(ev) => ev.key === 'Enter' && onOpen(r.issue.key)}
                      onPointerDown={(ev) => onDown(ev, r.issue, r.span!, draggable)}
                      onPointerUp={() => (draggable ? onUp(r.issue) : onOpen(r.issue.key))}
                      className={cn('group relative h-full touch-none rounded-[4px] outline-none ring-offset-1 ring-offset-surface focus-visible:ring-2 focus-visible:ring-primary',
                        draggable ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer', finished && 'opacity-50', pending[r.issue.id] && 'animate-pulse')}
                      style={{ width: Math.max(dw, (e - s + 1) * dw) - 2, background: epic ? 'var(--fg-3)' : r.issue.status.color, opacity: epic && !r.own ? 0.45 : undefined }}
                    >
                      {draggable && !epic && (
                        <>
                          <span className="absolute inset-y-0 left-0 w-1.5 cursor-ew-resize rounded-l-[4px] group-hover:bg-black/15" />
                          <span className="absolute inset-y-0 right-0 w-1.5 cursor-ew-resize rounded-r-[4px] group-hover:bg-black/15" />
                        </>
                      )}
                    </div>
                  </Tooltip>
                  <span className={cn('pointer-events-none ml-2 whitespace-nowrap text-xs', epic ? 'font-medium text-fg-2' : 'text-fg-2', finished && 'line-through decoration-fg-3/50')}>
                    {epic ? r.issue.title : r.issue.key}
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}

/* ------------------------------- Table view ------------------------------- */

function TimelineTable({ data, onOpen }: { data: Timeline; onOpen: (key: string) => void }) {
  const byId = new Map(data.issues.map((i) => [i.id, i]))
  const rows = data.issues.filter((i) => spanOf(i)).sort((a, b) => spanOf(a)![0] - spanOf(b)![0])
  const th = 'px-3 py-2 text-left text-[11px] font-medium uppercase tracking-wide text-fg-3'
  const td = 'px-3 py-2 text-[13px]'
  return (
    <div className="overflow-auto rounded-xl border border-line bg-surface">
      <table className="w-full">
        <thead><tr className="border-b border-line"><th className={th}>Issue</th><th className={th}>Epic</th><th className={th}>Start</th><th className={th}>Due</th><th className={th}>Days</th><th className={th}>Status</th><th className={th}>Blocked by</th></tr></thead>
        <tbody>
          {rows.map((i) => {
            const [s, e] = spanOf(i)!
            const blockers = data.dependencies.filter((l) => l.blockedId === i.id).map((l) => byId.get(l.blockerId)?.key).filter(Boolean)
            return (
              <tr key={i.id} className="border-b border-line last:border-0 hover:bg-subtle/60">
                <td className={td}><button onClick={() => onOpen(i.key)} className="flex items-center gap-2 text-left"><span className="font-mono text-[11px] text-fg-3">{i.key}</span>{i.title}</button></td>
                <td className={cn(td, 'text-fg-2')}>{(i.epicId && byId.get(i.epicId)?.title) || '—'}</td>
                <td className={cn(td, 'tabular')}>{i.startDate ? formatDate(i.startDate) : '—'}</td>
                <td className={cn(td, 'tabular')}>{i.dueDate ? formatDate(i.dueDate) : '—'}</td>
                <td className={cn(td, 'tabular text-fg-2')}>{e - s + 1}</td>
                <td className={td}><span className="flex items-center gap-1.5"><StatusIcon category={i.status.category} color={i.status.color} />{i.status.name}</span></td>
                <td className={cn(td, 'font-mono text-[11px] text-fg-2')}>{blockers.join(', ') || '—'}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

/* ------------------------------- Milestones ------------------------------- */

function MilestonesDialog({ open, onOpenChange, projectId, milestones, canEdit, focus }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  projectId: string
  milestones: Milestone[]
  canEdit: boolean
  focus: string | null
}) {
  const actions = useMilestoneActions(projectId)
  const [name, setName] = useState('')
  const [date, setDate] = useState('')
  const fail = (e: unknown) => toast.error(errorText(e))
  const add = (ev: React.FormEvent) => {
    ev.preventDefault()
    if (!name.trim() || !date) return
    actions.create.mutate({ name: name.trim(), date }, { onSuccess: () => { setName(''); setDate('') }, onError: fail })
  }
  const dateInput = 'h-8 rounded-md border border-line bg-surface px-2 text-[13px] text-fg outline-none focus:border-primary [color-scheme:light] dark:[color-scheme:dark]'

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Milestones" description="Key dates shown as diamonds on the timeline.">
        <div className="space-y-1 px-5 pb-4 pt-2">
          {milestones.length === 0 && <p className="py-3 text-[13px] text-fg-3">No milestones yet.</p>}
          {milestones.map((m) => (
            <div key={m.id} className={cn('flex items-center gap-2 rounded-lg px-2 py-1.5', focus === m.id && 'bg-primary-soft')}>
              <button disabled={!canEdit} aria-label={m.completedAt ? `Reopen ${m.name}` : `Mark ${m.name} done`}
                onClick={() => actions.update.mutate({ id: m.id, completed: !m.completedAt }, { onError: fail })}
                className={cn('flex size-4 shrink-0 items-center justify-center rounded border', m.completedAt ? 'border-success bg-success text-white' : 'border-fg-3')}>
                {m.completedAt && <Check className="size-3" />}
              </button>
              <span className={cn('min-w-0 flex-1 truncate text-[13px]', m.completedAt && 'text-fg-3 line-through')}>{m.name}</span>
              {canEdit ? (
                <input type="date" aria-label={`${m.name} date`} className={dateInput} defaultValue={m.date.slice(0, 10)}
                  onChange={(e) => e.target.value && actions.update.mutate({ id: m.id, date: e.target.value }, { onError: fail })} />
              ) : <span className="text-xs tabular text-fg-2">{formatDate(m.date)}</span>}
              {canEdit && (
                <Button variant="ghost" size="icon-xs" aria-label={`Delete ${m.name}`}
                  onClick={() => window.confirm(`Delete milestone “${m.name}”?`) && actions.remove.mutate(m.id, { onError: fail })}><Trash2 /></Button>
              )}
            </div>
          ))}
        </div>
        {canEdit && (
          <form onSubmit={add} className="flex items-center gap-2 border-t border-line px-5 py-3">
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Milestone name" aria-label="Milestone name" maxLength={100} />
            <input type="date" required aria-label="Milestone date" value={date} onChange={(e) => setDate(e.target.value)} className={dateInput} />
            <Button type="submit" size="sm" disabled={!name.trim() || !date || actions.create.isPending}>Add</Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}

/* ---------------------------------- Page ---------------------------------- */

function Unscheduled({ items, onOpen }: { items: TimelineIssue[]; onOpen: (key: string) => void }) {
  if (!items.length) return null
  return (
    <Card className="mt-4">
      <CardHeader className="pb-3" title={`Unscheduled · ${items.length}`} description="Issues without a start or due date. Set dates on the issue to place it on the timeline." />
      <div className="flex flex-wrap gap-1.5 px-4 pb-4">
        {items.map((i) => (
          <button key={i.id} onClick={() => onOpen(i.key)} className="flex max-w-[280px] items-center gap-1.5 rounded-md border border-line px-2 py-1 text-[12.5px] hover:bg-subtle">
            {i.type.level === 'EPIC' ? <Layers className="size-3.5 text-fg-3" /> : <StatusIcon category={i.status.category} color={i.status.color} />}
            <span className="font-mono text-[11px] text-fg-3">{i.key}</span>
            <span className="truncate">{i.title}</span>
          </button>
        ))}
      </div>
    </Card>
  )
}

function Legend({ children }: { children: ReactNode }) {
  return <span className="inline-flex items-center gap-1.5 text-xs text-fg-2">{children}</span>
}

export function TimelinePage() {
  const { key } = useParams()
  const { projects, can, openIssue } = useShell()
  const project = projects.find((p) => p.key === key)
  const timeline = useTimeline(project?.id)
  const [zoom, setZoom] = useState<Zoom>('week')
  const [view, setView] = useState<'chart' | 'table'>('chart')
  const [milestones, setMilestones] = useState<{ open: boolean; focus: string | null }>({ open: false, focus: null })
  const [today] = useState(localToday)
  const scrollRef = useRef<HTMLDivElement>(null)
  const data = timeline.data
  const built = useMemo(() => (data ? buildRows(data) : null), [data])

  const scrollToToday = (smooth = true) => {
    const el = scrollRef.current
    if (!el || !data) return
    const marker = el.querySelector<HTMLElement>('[data-today]')
    // The line sits in the chart column, which starts after the sticky issue column.
    if (marker) el.scrollTo({ left: Math.max(0, marker.offsetLeft - (el.clientWidth - LEFT) / 4), behavior: smooth ? 'smooth' : 'auto' })
  }
  // Start with today in view, and keep it there across zoom changes.
  useEffect(() => { if (view === 'chart') scrollToToday(false) }, [data, zoom, view]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!project) return <EmptyState className="h-full" icon={<SearchX />} title="Project not found" description={`No project with key “${key}” in this workspace.`} />
  const canEditIssues = can('issue.edit', project.id)
  const canEditProject = can('project.edit', project.id)
  const empty = data && built && built.rows.length === 0

  return (
    <Page
      title="Timeline"
      description={`${project.name} · plan by dates, milestones and dependencies`}
      actions={<Button size="sm" variant="secondary" onClick={() => setMilestones({ open: true, focus: null })}><Flag />Milestones{data?.milestones.length ? ` · ${data.milestones.length}` : ''}</Button>}
      toolbar={
        <>
          <Tabs value={view} onValueChange={(v) => setView(v as 'chart' | 'table')}>
            <TabsList><TabsTrigger value="chart">Chart</TabsTrigger><TabsTrigger value="table">Table</TabsTrigger></TabsList>
          </Tabs>
          {view === 'chart' && (
            <>
              <Tabs value={zoom} onValueChange={(v) => setZoom(v as Zoom)}>
                <TabsList><TabsTrigger value="week">Week</TabsTrigger><TabsTrigger value="month">Month</TabsTrigger><TabsTrigger value="quarter">Quarter</TabsTrigger></TabsList>
              </Tabs>
              <Button size="sm" variant="ghost" onClick={() => scrollToToday()}>Today</Button>
              <div className="ml-auto flex flex-wrap items-center gap-4">
                <Legend><span className="h-2.5 w-5 rounded-[3px] bg-fg-3" />Bar colour = status</Legend>
                <Legend><Diamond className="size-3 fill-primary text-primary" />Milestone</Legend>
                <Legend><svg width="22" height="8"><path d="M0,4H16" stroke="var(--fg-3)" strokeWidth="1.5" /><path d="M15,0L21,4L15,8Z" fill="var(--fg-3)" /></svg>Blocks</Legend>
                <Legend><svg width="22" height="8"><path d="M0,4H16" stroke="var(--danger)" strokeWidth="1.5" strokeDasharray="4 3" /><path d="M15,0L21,4L15,8Z" fill="var(--danger)" /></svg>Starts before its blocker ends</Legend>
              </div>
            </>
          )}
        </>
      }
    >
      {timeline.isLoading || !data || !built ? <Skeleton className="h-[420px] w-full rounded-xl" />
        : empty ? (
          <EmptyState className="h-[320px] rounded-xl border border-line" icon={<CalendarRange />} title="Nothing scheduled yet"
            description="Give issues a start or due date and they appear here, grouped by epic." />
        )
        : view === 'chart'
          ? <Gantt data={data} projectId={project.id} zoom={zoom} canEdit={canEditIssues} onOpen={openIssue} today={today} scrollRef={scrollRef}
            onMilestone={(m) => setMilestones({ open: true, focus: m.id })} />
          : <TimelineTable data={data} onOpen={openIssue} />}
      {built && <Unscheduled items={built.unscheduled} onOpen={openIssue} />}
      <MilestonesDialog open={milestones.open} onOpenChange={(open) => setMilestones((m) => ({ ...m, open }))}
        projectId={project.id} milestones={data?.milestones ?? []} canEdit={canEditProject} focus={milestones.focus} />
    </Page>
  )
}
