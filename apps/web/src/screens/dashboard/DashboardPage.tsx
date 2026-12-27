import { useMemo, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, ArrowDownRight, ArrowUpRight, CircleCheck, CircleDot, Clock, Inbox, IterationCw, Users } from 'lucide-react'
import { cn, colorFor, daysUntil, timeAgo } from '@/lib/utils'
import { useAuth } from '@/features/auth'
import { useDashboard, type DashboardSprint, type FeedItem } from '@/features/dashboard'
import { useIssues, type Issue } from '@/features/issues'
import { useMembers, type Member } from '@/features/team'
import { Avatar, Card, CardHeader, EmptyState, ProjectIcon, Skeleton, StatusIcon, Tooltip } from '@/design/ui'
import { useShell } from '@/shell/shell-context'
import { IssueRow, Page } from '../common'

const OPEN_CATEGORIES = ['BACKLOG', 'TODO', 'IN_PROGRESS', 'REVIEW']

/* --------------------------------- Figures -------------------------------- */

/** Stat tile: sentence-case label, a proportional-figure value, an optional note or delta. */
function StatTile({ label, value, icon, note }: { label: string; value: number | undefined; icon: ReactNode; note?: ReactNode }) {
  return (
    <Card className="p-4">
      <div className="flex items-center gap-1.5 text-xs text-fg-2 [&_svg]:size-3.5 [&_svg]:text-fg-3">{icon}{label}</div>
      <div className="mt-1.5 text-[28px] font-semibold leading-none tracking-tight text-fg">{value === undefined ? <Skeleton className="h-7 w-12" /> : value.toLocaleString()}</div>
      {note && <div className="mt-2 text-xs text-fg-3">{note}</div>}
    </Card>
  )
}

/** Change vs the previous period. More done is good, so up reads as success. */
function Delta({ now, before, period }: { now: number; before: number; period: string }) {
  const diff = now - before
  if (!diff) return <>Same as the {period}</>
  const up = diff > 0
  return (
    <span className="inline-flex items-center gap-0.5">
      <span className={cn('inline-flex items-center font-medium', up ? 'text-success' : 'text-danger')}>
        {up ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}{up ? '+' : '−'}{Math.abs(diff)}
      </span>
      &nbsp;vs the {period}
    </span>
  )
}

type Severity = 'ok' | 'warn' | 'over'
const FILL: Record<Severity, string> = { ok: 'bg-primary', warn: 'bg-warning', over: 'bg-danger' }
// The unfilled track is a lighter step of the same ramp, so the state reads across the whole bar.
const TRACK: Record<Severity, string> = { ok: 'bg-primary-soft', warn: 'bg-warning-soft', over: 'bg-danger-soft' }

/** Meter: a ratio against a limit. Values over the limit fill the bar. */
function Meter({ value, severity = 'ok', label }: { value: number; severity?: Severity; label: string }) {
  const pct = Math.round(Math.min(1, Math.max(0, value)) * 100)
  return (
    <div role="meter" aria-label={label} aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}
      className={cn('h-2 w-full overflow-hidden rounded-full', TRACK[severity])}>
      <div className={cn('h-full rounded-full transition-[width] duration-700 ease-out-expo', FILL[severity])} style={{ width: `${pct}%` }} />
    </div>
  )
}

/* --------------------------------- Sections -------------------------------- */

function SprintRow({ s }: { s: DashboardSprint }) {
  const left = daysUntil(s.endDate)
  const ratio = s.points ? s.donePoints / s.points : s.issueCount ? s.doneCount / s.issueCount : 0
  return (
    <li>
      <Link to={`/p/${s.project.key}/board`} className="block rounded-lg px-2 py-2 transition-colors hover:bg-subtle/70">
        <div className="flex items-center gap-2 text-[13px]">
          <ProjectIcon icon={s.project.icon ?? 'box'} color={s.project.color ?? colorFor(s.project.id)} size="xs" />
          <span className="min-w-0 flex-1 truncate font-medium">{s.name}</span>
          <span className={cn('shrink-0 text-xs', left !== null && left < 0 ? 'text-danger' : 'text-fg-3')}>
            {left === null ? 'no end date' : left < 0 ? `${-left}d overdue` : `${left}d left`}
          </span>
        </div>
        <Tooltip content={`${s.doneCount} of ${s.issueCount} issues · ${s.donePoints} of ${s.points} points done`}>
          <div className="mt-2 flex items-center gap-3">
            <Meter value={ratio} label={`${s.name} progress`} />
            <span className="w-20 shrink-0 text-right text-xs text-fg-2 tabular">{s.donePoints}/{s.points} pts</span>
          </div>
        </Tooltip>
      </Link>
    </li>
  )
}

function WorkloadRow({ m }: { m: Member }) {
  const ratio = m.capacity ? m.openPoints / m.capacity : m.openPoints ? 2 : 0
  const severity: Severity = ratio > 1 ? 'over' : ratio >= 0.8 ? 'warn' : 'ok'
  return (
    <li className="px-2 py-1.5">
      <div className="flex items-center gap-2 text-[13px]">
        <Avatar member={{ id: m.userId, name: m.name, avatarColor: m.avatarColor }} size="sm" />
        <span className="min-w-0 flex-1 truncate">{m.name}</span>
        {severity === 'over' && <span className="inline-flex items-center gap-1 text-xs font-medium text-fg"><AlertTriangle className="size-3.5 text-danger" />Over capacity</span>}
      </div>
      <Tooltip content={`${m.openIssues} open issues · ${m.openPoints} of ${m.capacity} points per sprint`}>
        <div className="mt-1.5 flex items-center gap-3">
          <Meter value={ratio} severity={severity} label={`${m.name} workload`} />
          <span className="w-20 shrink-0 text-right text-xs text-fg-2 tabular">{m.openPoints}/{m.capacity} pts</span>
        </div>
      </Tooltip>
    </li>
  )
}

function feedSentence(a: FeedItem): ReactNode {
  const strong = (t: ReactNode) => <span className="font-medium text-fg">{t}</span>
  switch (a.action) {
    case 'CREATED': return <>created</>
    case 'COMMENTED': return <>commented on</>
    case 'ASSIGNED': return a.assignee ? <>assigned {strong(a.assignee.name)} to</> : <>unassigned</>
    case 'STATUS_CHANGED':
      return <>moved{a.status && <> to <span className="inline-flex items-center gap-1 font-medium text-fg"><StatusIcon category={a.status.category} color={a.status.color} />{a.status.name}</span></>}</>
    case 'SPRINT_STARTED': return <>started {strong(a.sprint?.name ?? 'a sprint')}</>
    case 'SPRINT_COMPLETED': return <>completed {strong(a.sprint?.name ?? 'a sprint')}</>
    case 'DELETED': return <>deleted <span className="font-mono text-[11px]">{a.deleted?.key}</span> {a.deleted?.title}</>
  }
}

function FeedRow({ a, onOpen }: { a: FeedItem; onOpen: (key: string) => void }) {
  return (
    <li className="flex gap-3 px-4 py-2.5 text-[13px]">
      <Avatar member={a.actor} size="md" className="mt-0.5" />
      <div className="min-w-0 flex-1 text-fg-2">
        <span className="font-medium text-fg">{a.actor.name}</span> {feedSentence(a)}{' '}
        {a.issue && (
          <button onClick={() => onOpen(a.issue!.key)} className="text-left text-fg hover:underline">
            <span className="font-mono text-[11px] text-fg-3">{a.issue.key}</span> {a.issue.title}
          </button>
        )}
        {a.excerpt && <p className="mt-1 line-clamp-2 rounded-md bg-subtle px-2 py-1 text-[12.5px]">{a.excerpt}</p>}
        <div className="mt-0.5 text-[11px] text-fg-3">{a.project && `${a.project.key} · `}{timeAgo(a.createdAt)}</div>
      </div>
    </li>
  )
}

/* ---------------------------------- Page ---------------------------------- */

const dueOrder = (a: Issue, b: Issue) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999')

export function DashboardPage() {
  const { user } = useAuth()
  const { workspace, openIssue } = useShell()
  const ws = workspace?.id
  const dashboard = useDashboard(ws)
  const members = useMembers(ws)
  const mine = useIssues(ws, { assigneeId: ['me'], statusCategory: OPEN_CATEGORIES })
  const myWork = useMemo(() => (mine.data?.pages.flatMap((p) => p.items) ?? []).filter((i) => i.type.level !== 'EPIC').sort(dueOrder), [mine.data])
  const workload = useMemo(() => [...(members.data ?? [])].sort((a, b) => b.openPoints / (b.capacity || 1) - a.openPoints / (a.capacity || 1)), [members.data])
  const stats = dashboard.data?.stats
  const overdueMine = myWork.filter((i) => (daysUntil(i.dueDate) ?? 1) < 0).length

  return (
    <Page title={`Welcome back${user ? `, ${user.name.split(' ')[0]}` : ''}`} description={workspace ? `${workspace.name} at a glance` : undefined}>
      <section aria-label="Key numbers" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Open issues" icon={<CircleDot />} value={stats?.open} note={`${myWork.length} assigned to you`} />
        <StatTile label="In progress" icon={<Clock />} value={stats?.inProgress} note="In progress or in review" />
        <StatTile label="Overdue" icon={<AlertTriangle />} value={stats?.overdue}
          note={stats?.overdue ? <span className="inline-flex items-center gap-1"><AlertTriangle className="size-3.5 text-danger" />{overdueMine} of them yours</span> : 'Nothing past its due date'} />
        <StatTile label="Done in the last 7 days" icon={<CircleCheck />} value={stats?.doneLast7}
          note={stats && <Delta now={stats.doneLast7} before={stats.donePrev7} period="7 days before" />} />
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-6">
          <Card className="overflow-hidden">
            <CardHeader className="pb-3" title="My work" description="Open issues assigned to you, soonest due first" />
            {mine.isLoading ? (
              <div className="space-y-2 p-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-8" />)}</div>
            ) : myWork.length ? (
              <div className="border-t border-line">{myWork.slice(0, 12).map((i) => <IssueRow key={i.id} issue={i} onOpen={(x) => openIssue(x.key)} />)}</div>
            ) : (
              <EmptyState icon={<Inbox />} title="Nothing assigned to you" description="Issues assigned to you show up here." />
            )}
            {myWork.length > 12 && (
              <div className="border-t border-line px-4 py-2 text-xs"><Link to="/issues" className="text-primary hover:underline">See all {myWork.length} in Issues</Link></div>
            )}
          </Card>

          <Card className="overflow-hidden">
            <CardHeader className="pb-3" title="Recent activity" description="What changed across the workspace" />
            {dashboard.isLoading ? (
              <div className="space-y-2 p-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-8" />)}</div>
            ) : dashboard.data?.activity.length ? (
              <ul className="divide-y divide-line border-t border-line">{dashboard.data.activity.map((a) => <FeedRow key={a.id} a={a} onOpen={openIssue} />)}</ul>
            ) : (
              <EmptyState title="No activity yet" description="Create an issue to get things going." />
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Active sprints" />
            <div className="px-2 pb-3">
              {dashboard.isLoading ? <Skeleton className="mx-2 h-16" />
                : dashboard.data?.activeSprints.length ? <ul>{dashboard.data.activeSprints.map((s) => <SprintRow key={s.id} s={s} />)}</ul>
                : <EmptyState icon={<IterationCw />} title="No active sprints" description="Start one from a project's Backlog or Sprints page." />}
            </div>
          </Card>
          <Card>
            <CardHeader title="Team workload" description="Open points against capacity per sprint" />
            <div className="px-2 pb-3">
              {members.isLoading ? <Skeleton className="mx-2 h-24" />
                : workload.length ? <ul>{workload.map((m) => <WorkloadRow key={m.userId} m={m} />)}</ul>
                : <EmptyState icon={<Users />} title="No members" />}
            </div>
            <div className="border-t border-line px-4 py-2 text-xs"><Link to="/team" className="text-primary hover:underline">Manage capacity on the Team page</Link></div>
          </Card>
        </div>
      </div>
    </Page>
  )
}
