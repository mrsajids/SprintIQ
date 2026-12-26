import { Link } from 'react-router-dom'
import { ArrowUpRight, CircleCheck, CircleDot, Flame, Timer } from 'lucide-react'
import { useStore } from '@/store/store'
import { isDone, sprintStats } from '@/store/selectors'
import { cn, formatDate, timeAgo } from '@/lib/utils'
import { Avatar, Card, CardBody, CardHeader, Progress, ProjectIcon, Button } from '@/design/ui'
import { BarChart, IssueRow, Legend, Page } from './common'

const DAY = 86_400_000

export function Dashboard() {
  const { db, lk, me } = useStore()
  const work = db.issues.filter((i) => i.type !== 'epic')
  const open = work.filter((i) => !isDone(db, i))
  const inProgress = work.filter((i) => ['s-progress', 's-review'].includes(i.statusId))
  const weekAgo = Date.now() - 7 * DAY
  const doneWeek = work.filter((i) => i.completedAt && new Date(i.completedAt).getTime() > weekAgo)
  const overdue = open.filter((i) => i.dueDate && new Date(i.dueDate).getTime() < Date.now())
  const active = db.sprints.filter((s) => s.state === 'active')
  const mine = open.filter((i) => i.assigneeId === me.id && i.type !== 'subtask').sort((a, b) => a.rank - b.rank).slice(0, 7)

  const start = new Date().setHours(0, 0, 0, 0) - 13 * DAY
  const perDay = Array.from({ length: 14 }, (_, d) => {
    const from = start + d * DAY
    const n = work.filter((i) => i.completedAt && +new Date(i.completedAt) >= from && +new Date(i.completedAt) < from + DAY).length
    return { label: new Date(from).toLocaleDateString('en', { weekday: 'narrow' }), values: [n] }
  })

  const workload = db.members
    .filter((m) => m.role !== 'Viewer')
    .map((m) => {
      const pts = db.issues
        .filter((i) => i.assigneeId === m.id && i.sprintId && lk.sprint.get(i.sprintId)?.state === 'active' && i.type !== 'subtask' && !isDone(db, i))
        .reduce((s, i) => s + (i.estimate ?? 0), 0)
      return { m, pts }
    })
    .sort((a, b) => b.pts / (b.m.capacity || 1) - a.pts / (a.m.capacity || 1))
    .slice(0, 7)

  const hour = new Date().getHours()
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'

  const kpis = [
    { label: 'Open issues', value: open.length, icon: CircleDot, sub: `${work.length} total` },
    { label: 'In progress', value: inProgress.length, icon: Timer, sub: 'across 5 sprints' },
    { label: 'Completed this week', value: doneWeek.length, icon: CircleCheck, sub: '+18% vs last week' },
    { label: 'Overdue', value: overdue.length, icon: Flame, sub: 'need attention', alert: overdue.length > 0 },
  ]

  return (
    <Page
      title={`${greet}, ${me.name.split(' ')[0]}`}
      description={`Here’s what’s happening across ${db.projects.length} projects today · ${formatDate(new Date().toISOString(), { weekday: 'long', month: 'long', day: 'numeric' })}`}
    >
      <div className="stagger grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpis.map((k) => (
          <Card key={k.label} className="p-4">
            <div className="flex items-center justify-between text-xs font-medium text-fg-2">
              {k.label}
              <k.icon className={cn('size-4', k.alert ? 'text-danger' : 'text-fg-3')} />
            </div>
            <div className="mt-2 text-[26px] font-semibold leading-none tracking-tight tabular">{k.value}</div>
            <div className={cn('mt-1.5 text-xs', k.alert ? 'text-danger' : 'text-fg-3')}>{k.sub}</div>
          </Card>
        ))}
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Active sprints" description="Points completed vs. time elapsed" />
          <CardBody className="grid gap-1 pt-3">
            {active.map((s) => {
              const p = lk.project.get(s.projectId)!
              const st = sprintStats(db, s)
              const behind = st.pct + 0.2 < st.elapsed
              return (
                <Link key={s.id} to={`/p/${p.key}/board`} className="group grid grid-cols-[auto_1fr_auto] items-center gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-subtle sm:grid-cols-[auto_minmax(0,220px)_1fr_auto]">
                  <ProjectIcon icon={p.icon} color={p.color} size="lg" />
                  <div className="min-w-0">
                    <div className="truncate text-[13px] font-medium">{s.name}</div>
                    <div className="truncate text-xs text-fg-3">{s.goal}</div>
                  </div>
                  <div className="col-span-3 sm:col-span-1">
                    <div className="mb-1 flex justify-between text-[11px] text-fg-3 tabular">
                      <span>{st.done}/{st.total} pts</span>
                      <span>{st.daysLeft}d left</span>
                    </div>
                    <div className="relative">
                      <Progress value={st.pct} color={p.color} />
                      <span className="absolute -top-0.5 h-2.5 w-0.5 rounded-full bg-fg-2" style={{ left: `${st.elapsed * 100}%` }} title="Time elapsed" />
                    </div>
                  </div>
                  <span className={cn('row-start-1 hidden text-xs font-medium sm:col-start-4 sm:block', behind ? 'text-warning' : 'text-success')}>
                    {behind ? 'Behind' : 'On pace'}
                  </span>
                </Link>
              )
            })}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Throughput" description="Issues completed per day, last 14 days" />
          <CardBody className="pt-2">
            <BarChart data={perDay} series={[{ label: 'Completed', color: 'var(--primary)' }]} height={250} width={380} />
          </CardBody>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="overflow-hidden xl:col-span-2">
          <CardHeader
            title="My issues"
            description={`${open.filter((i) => i.assigneeId === me.id).length} open · assigned to you`}
            actions={<Button asChild variant="ghost" size="xs"><Link to="/issues">View all <ArrowUpRight /></Link></Button>}
          />
          <div className="mt-3 border-t border-line">
            {mine.map((i) => <IssueRow key={i.id} issue={i} />)}
          </div>
        </Card>

        <Card>
          <CardHeader title="Team workload" description="Open sprint points vs. capacity" />
          <CardBody className="space-y-3 pt-3">
            {workload.map(({ m, pts }) => {
              const ratio = pts / (m.capacity || 1)
              return (
                <div key={m.id} className="flex items-center gap-2.5">
                  <Avatar member={m} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex justify-between text-xs">
                      <span className="truncate font-medium">{m.name}</span>
                      <span className={cn('tabular', ratio > 1 ? 'font-medium text-danger' : 'text-fg-3')}>{pts}/{m.capacity}</span>
                    </div>
                    <Progress value={ratio} size="sm" color={ratio > 1 ? 'var(--danger)' : ratio > 0.85 ? 'var(--warning)' : 'var(--primary)'} />
                  </div>
                </div>
              )
            })}
            <div className="pt-1"><Legend items={[{ label: 'Within capacity', color: 'var(--primary)' }, { label: 'Over capacity', color: 'var(--danger)' }]} /></div>
          </CardBody>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader title="Recent activity" />
        <CardBody className="pt-3">
          <ol className="relative space-y-4 before:absolute before:bottom-2 before:left-[11px] before:top-2 before:w-px before:bg-line">
            {db.activity.slice(0, 8).map((a) => {
              const issue = a.issueId ? lk.issue.get(a.issueId) : null
              const actor = lk.member.get(a.actorId)
              return (
                <li key={a.id} className="relative flex gap-3 text-[13px]">
                  <Avatar member={actor} size="md" className="ring-4 ring-surface" />
                  <div className="min-w-0 flex-1 pt-0.5">
                    <span className="font-medium">{actor?.name}</span>{' '}
                    <span className="text-fg-2">
                      {a.verb === 'started_sprint' ? `started ${a.detail}` : a.verb === 'commented' ? 'commented on' : a.detail}
                    </span>{' '}
                    {issue && <span className="font-mono text-xs text-fg-3">{issue.key}</span>}
                    {issue && <div className="truncate text-xs text-fg-3">{issue.title}</div>}
                  </div>
                  <span className="shrink-0 pt-0.5 text-xs text-fg-3">{timeAgo(a.createdAt)}</span>
                </li>
              )
            })}
          </ol>
        </CardBody>
      </Card>
    </Page>
  )
}
