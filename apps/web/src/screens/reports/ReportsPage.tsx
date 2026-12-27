import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useParams } from 'react-router-dom'
import { BarChart3, ChevronDown, SearchX } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useSprints } from '@/features/issues'
import { useBreakdown, useBurndown, useVelocity, type Breakdown, type BreakdownGroup, type Burndown, type Velocity } from '@/features/reports'
import {
  Avatar, Button, Card, CardHeader, EmptyState, Menu, MenuContent, MenuRadioGroup, MenuRadioItem, MenuTrigger, Skeleton, Tabs, TabsList, TabsTrigger,
} from '@/design/ui'
import { useShell } from '@/shell/shell-context'
import { Page, formatDate } from '../common'

/* --------------------------------- Helpers -------------------------------- */

const shortDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' })
const pts = (n: number) => `${Math.round(n * 10) / 10} pt${n === 1 ? '' : 's'}`

/** A rounded "nice" maximum for a value axis, plus its tick values. */
function niceTicks(max: number, count = 4) {
  if (max <= 0) return { top: 4, ticks: [0, 1, 2, 3, 4] }
  const raw = max / count
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw
  const top = Math.ceil(max / step) * step
  return { top, ticks: Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step) }
}

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, width] as const
}

/** Column with a 4px rounded top and a square base. */
function columnPath(x: number, y: number, w: number, h: number) {
  const r = Math.min(4, w / 2, h)
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`
}

function LegendItem({ swatch, children }: { swatch: 'line' | 'dash' | 'bar-1' | 'bar-muted'; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-fg-2">
      {swatch === 'line' && <span className="h-0.5 w-4 rounded-full bg-chart-1" />}
      {swatch === 'dash' && <span className="w-4 border-t-[1.5px] border-dashed border-fg-3" />}
      {swatch === 'bar-1' && <span className="size-2.5 rounded-[3px] bg-chart-1" />}
      {swatch === 'bar-muted' && <span className="size-2.5 rounded-[3px] bg-chart-muted" />}
      {children}
    </span>
  )
}

function ViewToggle({ value, onChange }: { value: 'chart' | 'table'; onChange: (v: 'chart' | 'table') => void }) {
  return (
    <Tabs value={value} onValueChange={(v) => onChange(v as 'chart' | 'table')}>
      <TabsList>
        <TabsTrigger value="chart">Chart</TabsTrigger>
        <TabsTrigger value="table">Table</TabsTrigger>
      </TabsList>
    </Tabs>
  )
}

function ChartTooltip({ x, width, children }: { x: number; width: number; children: ReactNode }) {
  const w = 168
  const left = Math.max(0, Math.min(x - w / 2, width - w))
  return (
    <div className="pointer-events-none absolute top-0 z-10 rounded-md border border-line bg-raised px-2.5 py-2 text-xs shadow-app-lg" style={{ left, width: w }}>
      {children}
    </div>
  )
}

const TipRow = ({ label, value, swatch }: { label: string; value: string; swatch?: ReactNode }) => (
  <div className="flex items-center justify-between gap-3 text-fg-2">
    <span className="inline-flex items-center gap-1.5">{swatch}{label}</span>
    <span className="tabular font-medium text-fg">{value}</span>
  </div>
)

const th = 'px-3 py-2 text-left text-[11px] font-medium uppercase tracking-wide text-fg-3'
const td = 'px-3 py-2 text-[13px] tabular'

/* -------------------------------- Burndown -------------------------------- */

const H = 240
const M = { top: 12, right: 64, bottom: 26, left: 36 }

function BurndownChart({ data }: { data: Burndown }) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const { points } = data
  const n = points.length
  const maxVal = Math.max(data.committedPoints, ...points.map((p) => p.remaining ?? 0))
  const { top, ticks } = niceTicks(maxVal)
  const iw = Math.max(0, width - M.left - M.right)
  const ih = H - M.top - M.bottom
  const x = (i: number) => M.left + (n === 1 ? iw / 2 : (i / (n - 1)) * iw)
  const y = (v: number) => M.top + ih - (v / top) * ih

  const actual = points.map((p, i) => ({ i, v: p.remaining })).filter((p): p is { i: number; v: number } => p.v !== null)
  const line = actual.map((p, k) => `${k ? 'L' : 'M'}${x(p.i)},${y(p.v)}`).join('')
  const area = actual.length ? `${line}L${x(actual[actual.length - 1].i)},${y(0)}L${x(actual[0].i)},${y(0)}Z` : ''
  const last = actual[actual.length - 1]
  const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(iw / 64))))

  const onMove = (e: React.PointerEvent<SVGRectElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const i = n === 1 ? 0 : Math.round(((e.clientX - box.left) / box.width) * (n - 1))
    setHover(Math.max(0, Math.min(n - 1, i)))
  }
  const hp = hover !== null ? points[hover] : null

  return (
    <div ref={ref} className="relative">
      {width > 0 && (
        <svg width={width} height={H} role="img" aria-label={`Burndown for ${data.sprint.name}`} className="block">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={M.left} x2={M.left + iw} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth={1} />
              <text x={M.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-fg-3 text-[11px] tabular">{t}</text>
            </g>
          ))}
          {points.map((p, i) => (i % every === 0 || i === n - 1) && (i === n - 1 || n - 1 - i >= every / 2) ? (
            <text key={p.date} x={x(i)} y={H - 8} textAnchor="middle" className="fill-fg-3 text-[11px]">{shortDate(p.date)}</text>
          ) : null)}
          {/* Ideal: dashed reference line, named at its end. */}
          <line x1={x(0)} y1={y(points[0].ideal)} x2={x(n - 1)} y2={y(0)} stroke="var(--fg-3)" strokeWidth={1.5} strokeDasharray="4 4" />
          <text x={x(n - 1) + 8} y={y(0)} dy="0.32em" className="fill-fg-3 text-[11px]">Ideal 0</text>
          {area && <path d={area} fill="var(--chart-1)" fillOpacity={0.1} />}
          {line && <path d={line} fill="none" stroke="var(--chart-1)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />}
          {last && (
            <>
              <circle cx={x(last.i)} cy={y(last.v)} r={4} fill="var(--chart-1)" stroke="var(--surface)" strokeWidth={2} />
              <text x={x(last.i) + 8} y={y(last.v)} dy="0.32em" className="fill-fg text-[12px] font-medium tabular">{pts(last.v)}</text>
            </>
          )}
          {hp && (
            <g pointerEvents="none">
              <line x1={x(hover!)} x2={x(hover!)} y1={M.top} y2={M.top + ih} stroke="var(--fg-3)" strokeWidth={1} />
              {hp.remaining !== null && <circle cx={x(hover!)} cy={y(hp.remaining)} r={4} fill="var(--chart-1)" stroke="var(--surface)" strokeWidth={2} />}
            </g>
          )}
          <rect x={M.left - 8} y={M.top} width={iw + 16} height={ih} fill="transparent" onPointerMove={onMove} onPointerLeave={() => setHover(null)} />
        </svg>
      )}
      {hp && (
        <ChartTooltip x={x(hover!)} width={width}>
          <p className="mb-1 font-medium text-fg">{shortDate(hp.date)}</p>
          <TipRow label="Remaining" value={hp.remaining === null ? '—' : pts(hp.remaining)} swatch={<span className="h-0.5 w-3 rounded-full bg-chart-1" />} />
          <TipRow label="Ideal" value={pts(hp.ideal)} swatch={<span className="w-3 border-t-[1.5px] border-dashed border-fg-3" />} />
        </ChartTooltip>
      )}
    </div>
  )
}

function BurndownTable({ data }: { data: Burndown }) {
  return (
    <div className="max-h-[240px] overflow-auto rounded-md border border-line">
      <table className="w-full">
        <thead className="sticky top-0 bg-surface"><tr className="border-b border-line"><th className={th}>Day</th><th className={cn(th, 'text-right')}>Remaining</th><th className={cn(th, 'text-right')}>Ideal</th></tr></thead>
        <tbody>
          {data.points.map((p) => (
            <tr key={p.date} className="border-b border-line last:border-0">
              <td className={td}>{shortDate(p.date)}</td>
              <td className={cn(td, 'text-right')}>{p.remaining === null ? '—' : p.remaining}</td>
              <td className={cn(td, 'text-right text-fg-2')}>{p.ideal}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function BurndownCard({ projectId }: { projectId: string }) {
  const sprints = useSprints(projectId)
  const options = useMemo(() => (sprints.data ?? []).filter((s) => s.status !== 'PLANNED'), [sprints.data])
  const [picked, setPicked] = useState<string>()
  const sprintId = picked ?? options[0]?.id
  const burndown = useBurndown(projectId, sprintId, !!sprintId)
  const [view, setView] = useState<'chart' | 'table'>('chart')
  const data = burndown.data
  const current = options.find((s) => s.id === sprintId)

  return (
    <Card>
      <CardHeader
        className="pb-3"
        title="Sprint burndown"
        description={data ? `${formatDate(data.sprint.startDate)} – ${formatDate(data.sprint.endDate)} · ${pts(data.committedPoints)} committed` : 'Points left in the sprint, day by day'}
        actions={options.length > 0 && (
          <>
            <Menu>
              <MenuTrigger asChild>
                <Button size="xs" variant="secondary">{current?.name ?? 'Sprint'}<ChevronDown /></Button>
              </MenuTrigger>
              <MenuContent align="end" className="w-52">
                <MenuRadioGroup value={sprintId} onValueChange={setPicked}>
                  {options.map((s) => <MenuRadioItem key={s.id} value={s.id}>{s.name}{s.status === 'ACTIVE' && <span className="ml-auto text-xs text-fg-3">Active</span>}</MenuRadioItem>)}
                </MenuRadioGroup>
              </MenuContent>
            </Menu>
            <ViewToggle value={view} onChange={setView} />
          </>
        )}
      />
      <div className="px-4 pb-4">
        {sprints.isLoading || (sprintId && burndown.isLoading) ? <Skeleton className="h-[240px] w-full" />
          : !data ? <EmptyState className="h-[240px]" icon={<BarChart3 />} title="No sprint to chart" description="Start a sprint to see its burndown." />
          : (
            <>
              {view === 'chart' && (
                <div className="mb-2 flex items-center gap-4">
                  <LegendItem swatch="line">Remaining</LegendItem>
                  <LegendItem swatch="dash">Ideal</LegendItem>
                </div>
              )}
              {view === 'chart' ? <BurndownChart data={data} /> : <BurndownTable data={data} />}
              <p className="mt-2 text-[11px] text-fg-3">Uses current estimates; issues count from the day they join the sprint.</p>
            </>
          )}
      </div>
    </Card>
  )
}

/* -------------------------------- Velocity -------------------------------- */

function VelocityChart({ data }: { data: Velocity }) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const list = data.sprints
  const right = 56
  const { top, ticks } = niceTicks(Math.max(1, ...list.flatMap((s) => [s.committed, s.completed])))
  const iw = Math.max(0, width - M.left - right)
  const ih = H - M.top - M.bottom
  const band = iw / list.length
  const bar = Math.min(24, Math.max(6, (band - 16) / 2))
  const y = (v: number) => M.top + ih - (v / top) * ih
  const cx = (i: number) => M.left + band * i + band / 2
  const s = hover !== null ? list[hover] : null

  return (
    <div ref={ref} className="relative">
      {width > 0 && (
        <svg width={width} height={H} role="img" aria-label="Velocity: committed and completed points per sprint" className="block">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={M.left} x2={M.left + iw} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth={1} />
              <text x={M.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-fg-3 text-[11px] tabular">{t}</text>
            </g>
          ))}
          {list.map((sp, i) => {
            const hc = y(0) - y(sp.committed)
            const hd = y(0) - y(sp.completed)
            return (
              <g key={sp.id} opacity={hover === null || hover === i ? 1 : 0.55}>
                {hc > 0 && <path d={columnPath(cx(i) - bar - 1, y(sp.committed), bar, hc)} fill="var(--chart-muted)" />}
                {hd > 0 && <path d={columnPath(cx(i) + 1, y(sp.completed), bar, hd)} fill="var(--chart-1)" />}
                <text x={cx(i)} y={H - 8} textAnchor="middle" className="fill-fg-3 text-[11px]">
                  {sp.name.length > 14 ? `${sp.name.slice(0, 13)}…` : sp.name}
                </text>
                <rect x={M.left + band * i} y={M.top} width={band} height={ih} fill="transparent"
                  onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)} />
              </g>
            )
          })}
          <g pointerEvents="none">
            <line x1={M.left} x2={M.left + iw} y1={y(data.average)} y2={y(data.average)} stroke="var(--fg-3)" strokeWidth={1.5} strokeDasharray="4 4" />
            <text x={M.left + iw + 8} y={y(data.average)} dy="0.32em" className="fill-fg-3 text-[11px] tabular">Avg {data.average}</text>
          </g>
        </svg>
      )}
      {s && (
        <ChartTooltip x={cx(hover!)} width={width}>
          <p className="mb-1 truncate font-medium text-fg">{s.name}</p>
          <TipRow label="Completed" value={pts(s.completed)} swatch={<span className="size-2 rounded-[2px] bg-chart-1" />} />
          <TipRow label="Committed" value={pts(s.committed)} swatch={<span className="size-2 rounded-[2px] bg-chart-muted" />} />
          {s.committed > 0 && <p className="mt-1 text-fg-3">{Math.round((s.completed / s.committed) * 100)}% of commitment</p>}
        </ChartTooltip>
      )}
    </div>
  )
}

function VelocityTable({ data }: { data: Velocity }) {
  return (
    <div className="overflow-auto rounded-md border border-line">
      <table className="w-full">
        <thead><tr className="border-b border-line"><th className={th}>Sprint</th><th className={cn(th, 'text-right')}>Committed</th><th className={cn(th, 'text-right')}>Completed</th><th className={cn(th, 'text-right')}>Rate</th></tr></thead>
        <tbody>
          {data.sprints.map((s) => (
            <tr key={s.id} className="border-b border-line last:border-0">
              <td className={cn(td, 'font-sans')}>{s.name}<span className="ml-2 text-xs text-fg-3">{formatDate(s.completedAt)}</span></td>
              <td className={cn(td, 'text-right text-fg-2')}>{s.committed}</td>
              <td className={cn(td, 'text-right')}>{s.completed}</td>
              <td className={cn(td, 'text-right text-fg-2')}>{s.committed ? `${Math.round((s.completed / s.committed) * 100)}%` : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function VelocityCard({ projectId }: { projectId: string }) {
  const velocity = useVelocity(projectId)
  const [view, setView] = useState<'chart' | 'table'>('chart')
  const data = velocity.data
  return (
    <Card>
      <CardHeader
        className="pb-3"
        title="Velocity"
        description={data?.sprints.length ? `Last ${data.sprints.length} completed sprint${data.sprints.length === 1 ? '' : 's'} · ${pts(data.average)} average` : 'Points completed per sprint'}
        actions={!!data?.sprints.length && <ViewToggle value={view} onChange={setView} />}
      />
      <div className="px-4 pb-4">
        {velocity.isLoading ? <Skeleton className="h-[240px] w-full" />
          : !data?.sprints.length ? <EmptyState className="h-[240px]" icon={<BarChart3 />} title="No completed sprints yet" description="Velocity appears once a sprint is completed." />
          : (
            <>
              {view === 'chart' && (
                <div className="mb-2 flex items-center gap-4">
                  <LegendItem swatch="bar-muted">Committed</LegendItem>
                  <LegendItem swatch="bar-1">Completed</LegendItem>
                  <LegendItem swatch="dash">Average completed</LegendItem>
                </div>
              )}
              {view === 'chart' ? <VelocityChart data={data} /> : <VelocityTable data={data} />}
            </>
          )}
      </div>
    </Card>
  )
}

/* -------------------------------- Breakdown ------------------------------- */

type Dimension = 'status' | 'type' | 'priority' | 'assignee'
const DIMENSIONS: { id: Dimension; label: string }[] = [
  { id: 'status', label: 'Status' }, { id: 'type', label: 'Type' }, { id: 'priority', label: 'Priority' }, { id: 'assignee', label: 'Assignee' },
]

function BreakdownRow({ group, max, total, dimension }: { group: BreakdownGroup; max: number; total: number; dimension: Dimension }) {
  return (
    <li className="grid grid-cols-[minmax(120px,180px)_1fr_auto] items-center gap-3 py-1.5">
      <span className="flex min-w-0 items-center gap-2 text-[13px] text-fg">
        {dimension === 'assignee'
          ? group.id ? <Avatar member={{ id: group.id, name: group.name, avatarColor: group.color }} size="xs" /> : <span className="size-4 rounded-full border border-dashed border-fg-3" />
          : <span className="size-2 shrink-0 rounded-full" style={{ background: group.color ?? 'var(--fg-3)' }} />}
        <span className="truncate">{group.name}</span>
      </span>
      <span className="h-2.5 rounded-r-[4px] bg-chart-1" style={{ width: `${Math.max(2, (group.count / max) * 100)}%` }} />
      <span className="w-[112px] text-right text-[13px] tabular text-fg">
        {group.count}<span className="ml-1.5 text-xs text-fg-3">{Math.round((group.count / total) * 100)}% · {pts(group.points)}</span>
      </span>
    </li>
  )
}

function BreakdownCard({ data, loading }: { data: Breakdown | undefined; loading: boolean }) {
  const [dimension, setDimension] = useState<Dimension>('status')
  const groups = data?.[dimension] ?? []
  const max = Math.max(1, ...groups.map((g) => g.count))
  return (
    <Card>
      <CardHeader
        className="pb-3"
        title="Open issues"
        description={data ? `${data.total} open · ${pts(data.points)} estimated` : 'Where the open work sits'}
        actions={
          <Tabs value={dimension} onValueChange={(v) => setDimension(v as Dimension)}>
            <TabsList>{DIMENSIONS.map((d) => <TabsTrigger key={d.id} value={d.id}>{d.label}</TabsTrigger>)}</TabsList>
          </Tabs>
        }
      />
      <div className="px-4 pb-4">
        {loading ? <Skeleton className="h-40 w-full" />
          : !data?.total ? <EmptyState className="h-40" icon={<BarChart3 />} title="No open issues" description="Everything in this project is done." />
          : <ul aria-label={`Open issues by ${dimension}`}>{groups.map((g) => <BreakdownRow key={g.id ?? 'none'} group={g} max={max} total={data.total} dimension={dimension} />)}</ul>}
      </div>
    </Card>
  )
}

/* ---------------------------------- Page ---------------------------------- */

export function ReportsPage() {
  const { key } = useParams()
  const { projects } = useShell()
  const project = projects.find((p) => p.key === key)
  const breakdown = useBreakdown(project?.id)

  if (!project) return <EmptyState className="h-full" icon={<SearchX />} title="Project not found" description={`No project with key “${key}” in this workspace.`} />
  const scrum = project.method !== 'KANBAN'

  return (
    <Page title="Reports" description={`${project.name} · ${scrum ? 'sprint progress and open work' : 'open work'}`}>
      <div className="grid gap-4 xl:grid-cols-2">
        {scrum && <BurndownCard projectId={project.id} />}
        {scrum && <VelocityCard projectId={project.id} />}
        <div className="xl:col-span-2"><BreakdownCard data={breakdown.data} loading={breakdown.isLoading} /></div>
      </div>
    </Page>
  )
}
