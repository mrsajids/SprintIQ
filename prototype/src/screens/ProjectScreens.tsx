// Board, Backlog, Sprints, Timeline, Reports: kept deliberately simple.
import { useState, type ReactNode } from 'react'
import { CalendarClock, CheckCircle2, ListChecks, MessageSquare, Plus, Zap } from 'lucide-react'
import { toast } from 'sonner'
import { useStore } from '@/store/store'
import { useUi } from '@/store/ui'
import { isDone, sprintStats } from '@/store/selectors'
import { cn, formatDate } from '@/lib/utils'
import { Avatar, Badge, Button, Card, CardBody, CardHeader, IssueTypeIcon, PriorityIcon, PRIORITY_META, Progress, STATUS_COLOR, Tooltip } from '@/design/ui'
import type { Issue } from '@/mock/types'
import { BarChart, BurndownChart, IssueRow, LabelChip, Legend, Page, useRouteProject } from './common'

const DAY = 86_400_000

/* --------------------------------- Board --------------------------------- */
function BoardCard({ issue, dragging, onDragStart, onDragEnd, onOpen }: {
  issue: Issue
  dragging: boolean
  onDragStart: () => void
  onDragEnd: () => void
  onOpen: () => void
}) {
  const { db, lk } = useStore()
  const status = lk.status.get(issue.statusId)!
  const done = status.category === 'done'
  const epic = issue.epicId ? lk.issue.get(issue.epicId) : undefined
  const subtasks = db.issues.filter((i) => i.parentId === issue.id)
  const subDone = subtasks.filter((s) => isDone(db, s)).length
  const commentCount = db.comments.filter((c) => c.issueId === issue.id).length
  const assignee = issue.assigneeId ? lk.member.get(issue.assigneeId) : null
  const daysLeft = issue.dueDate ? Math.ceil((+new Date(issue.dueDate) - Date.now()) / DAY) : null
  const dueSoon = !done && daysLeft !== null && daysLeft <= 3

  return (
    <div
      draggable
      onClick={onOpen}
      onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; onDragStart() }}
      onDragEnd={onDragEnd}
      className={cn(
        'group relative cursor-grab select-none rounded-[10px] border border-line bg-surface p-3 shadow-xs transition-[transform,box-shadow,border-color,opacity] duration-200',
        'hover:-translate-y-0.5 hover:border-line-strong hover:shadow-md active:cursor-grabbing',
        dragging && 'rotate-[1.5deg] scale-[0.98] opacity-40',
        issue.priority === 'urgent' && !done && 'before:absolute before:inset-y-2.5 before:left-0 before:w-[3px] before:rounded-r-full before:bg-prio-urgent',
      )}
    >
      {/* Top: key + type, avatar */}
      <div className="flex items-center gap-1.5">
        <IssueTypeIcon type={issue.type} size={14} />
        <span className="font-mono text-[11px] text-fg-3">{issue.key}</span>
        {done && <span className="ml-1 inline-flex items-center gap-0.5 text-[11px] font-medium text-success"><CheckCircle2 className="size-3" />Done</span>}
        <span className="ml-auto"><Avatar member={assignee} size="md" tooltip /></span>
      </div>

      {/* Title */}
      <p className={cn('mt-2 line-clamp-2 text-[13.5px] font-medium leading-snug text-fg', done && 'text-fg-2')}>{issue.title}</p>

      {/* Epic + labels */}
      {(epic || issue.labels.length > 0) && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1">
          {epic && (
            <span className="inline-flex h-5 max-w-full items-center gap-1 rounded-[5px] bg-[color-mix(in_oklab,var(--type-epic)_12%,transparent)] px-1.5 text-[11px] font-medium text-type-epic">
              <Zap className="size-2.5 shrink-0" fill="currentColor" /><span className="truncate">{epic.title}</span>
            </span>
          )}
          {issue.labels.map((l) => <LabelChip key={l} id={l} />)}
        </div>
      )}

      {/* Footer meta */}
      <div className="mt-3 flex items-center gap-2.5 border-t border-line/70 pt-2.5 text-[11.5px] text-fg-3">
        <Tooltip content={`${PRIORITY_META[issue.priority].label} priority`}><span className="flex"><PriorityIcon priority={issue.priority} /></span></Tooltip>
        {subtasks.length > 0 && (
          <span className={cn('flex items-center gap-1 tabular', subDone === subtasks.length && 'text-success')}>
            <ListChecks className="size-3.5" />{subDone}/{subtasks.length}
          </span>
        )}
        {commentCount > 0 && <span className="flex items-center gap-1 tabular"><MessageSquare className="size-3.5" />{commentCount}</span>}
        {dueSoon && (
          <span className={cn('flex items-center gap-1 font-medium', daysLeft! < 0 ? 'text-danger' : 'text-warning')}>
            <CalendarClock className="size-3.5" />{daysLeft! < 0 ? 'Overdue' : daysLeft === 0 ? 'Today' : `${daysLeft}d`}
          </span>
        )}
        <span className="ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-subtle px-1.5 text-[11px] font-semibold text-fg-2 tabular">
          {issue.estimate ?? '–'}
        </span>
      </div>
    </div>
  )
}

export function Board() {
  const project = useRouteProject()
  const { db, updateIssue } = useStore()
  const { openIssue, openCreateIssue } = useUi()
  const sprint = db.sprints.find((s) => s.projectId === project.id && s.state === 'active')
  const [dragId, setDragId] = useState<string | null>(null)
  const [over, setOver] = useState<string | null>(null)
  const columns = db.workflow.statuses.filter((s) => ['todo', 'in_progress', 'review', 'done'].includes(s.category))
  const items = db.issues
    .filter((i) => i.projectId === project.id && i.type !== 'epic' && i.type !== 'subtask' && (sprint ? i.sprintId === sprint.id : true))
    .sort((a, b) => PRIORITY_META[a.priority].order - PRIORITY_META[b.priority].order || a.rank - b.rank)
  const st = sprint ? sprintStats(db, sprint) : null
  const dragging = dragId ? db.issues.find((i) => i.id === dragId) : undefined

  return (
    <Page
      title={sprint ? sprint.name : `${project.name} board`}
      description={sprint ? `Goal: ${sprint.goal} · ends ${formatDate(sprint.endDate)}` : 'Kanban board'}
      actions={
        <>
          {st && (
            <div className="mr-2 hidden items-center gap-3 sm:flex">
              <div className="w-36">
                <div className="mb-1 flex justify-between text-[11px] text-fg-3 tabular"><span>{st.done}/{st.total} pts</span><span>{st.daysLeft}d left</span></div>
                <Progress value={st.pct} size="sm" color={project.color} />
              </div>
            </div>
          )}
          <Button variant="primary" onClick={() => toast('Sprint completed (mock)')}>Complete sprint</Button>
        </>
      }
    >
      <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-4 md:mx-0 md:grid md:grid-cols-4 md:px-0">
        {columns.map((col) => {
          const cards = items.filter((i) => i.statusId === col.id)
          const pts = cards.reduce((a, i) => a + (i.estimate ?? 0), 0)
          const color = STATUS_COLOR[col.category]
          const isOver = over === col.id && dragging?.statusId !== col.id
          const overWip = col.wipLimit !== null && cards.length > col.wipLimit
          return (
            <div
              key={col.id}
              onDragOver={(e) => { e.preventDefault(); setOver(col.id) }}
              onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(null) }}
              onDrop={() => {
                if (dragId && dragging?.statusId !== col.id) {
                  updateIssue(dragId, { statusId: col.id })
                  toast.success(`${dragging?.key} → ${col.name}`)
                }
                setDragId(null); setOver(null)
              }}
              className={cn(
                'flex w-[280px] shrink-0 flex-col rounded-xl bg-subtle/60 ring-1 ring-inset ring-line transition-[background-color,box-shadow] duration-200 md:w-auto',
                isOver && 'bg-primary-soft ring-2 ring-primary/50',
              )}
            >
              {/* Column header */}
              <div className="flex items-center gap-2 px-3 pb-2 pt-3">
                <span className="h-3.5 w-1 rounded-full" style={{ background: color }} />
                <span className="text-[13px] font-semibold">{col.name}</span>
                <span className="rounded-full bg-surface px-1.5 text-[11px] font-medium text-fg-2 ring-1 ring-line tabular">{cards.length}</span>
                <span className="text-[11px] text-fg-3 tabular">{pts} pts</span>
                <div className="ml-auto flex items-center gap-1">
                  {col.wipLimit && (
                    <Tooltip content={overWip ? 'Over the WIP limit' : 'Work-in-progress limit'}>
                      <span className={cn('rounded-md px-1.5 text-[10.5px] font-medium', overWip ? 'bg-danger-soft text-danger' : 'text-fg-3')}>
                        {cards.length}/{col.wipLimit}
                      </span>
                    </Tooltip>
                  )}
                  <Tooltip content="Add issue">
                    <Button variant="ghost" size="icon-xs" aria-label={`Add issue to ${col.name}`} onClick={() => openCreateIssue({ projectId: project.id, statusId: col.id })}><Plus /></Button>
                  </Tooltip>
                </div>
              </div>

              {/* Cards */}
              <div className="flex min-h-[120px] flex-1 flex-col gap-2 px-2 pb-2">
                {cards.map((i) => (
                  <BoardCard key={i.id} issue={i} dragging={dragId === i.id} onDragStart={() => setDragId(i.id)} onDragEnd={() => { setDragId(null); setOver(null) }} onOpen={() => openIssue(i.id)} />
                ))}
                {isOver && (
                  <div className="flex h-16 items-center justify-center rounded-[10px] border-2 border-dashed border-primary/40 text-xs font-medium text-primary animate-fade-in">
                    Move to {col.name}
                  </div>
                )}
                {!cards.length && !isOver && (
                  <div className="flex flex-1 items-center justify-center rounded-[10px] border border-dashed border-line-strong/70 py-8 text-xs text-fg-3">
                    Drop issues here
                  </div>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </Page>
  )
}

/* -------------------------------- Backlog -------------------------------- */
export function Backlog() {
  const project = useRouteProject()
  const { db, updateIssue } = useStore()
  const sprints = db.sprints.filter((s) => s.projectId === project.id && s.state !== 'completed')
  const work = db.issues.filter((i) => i.projectId === project.id && i.type !== 'epic' && i.type !== 'subtask').sort((a, b) => a.rank - b.rank)
  const backlog = work.filter((i) => !i.sprintId)
  const next = sprints.find((s) => s.state === 'planned')

  const Section = ({ title, meta, items, action }: { title: string; meta: string; items: typeof work; action?: ReactNode }) => (
    <Card className="overflow-hidden">
      <div className="flex items-center gap-2 border-b border-line px-3 py-2.5">
        <span className="text-[13px] font-semibold">{title}</span><span className="text-xs text-fg-3">{meta}</span>
        <div className="ml-auto">{action}</div>
      </div>
      {items.map((i) => <IssueRow key={i.id} issue={i} />)}
      {!items.length && <div className="py-6 text-center text-xs text-fg-3">No issues</div>}
    </Card>
  )

  return (
    <Page title="Backlog" description={`${project.name} · plan upcoming work`}>
      <div className="space-y-4">
        {sprints.map((s) => {
          const items = work.filter((i) => i.sprintId === s.id)
          return (
            <Section key={s.id} title={s.name} items={items}
              meta={`${formatDate(s.startDate)} – ${formatDate(s.endDate)} · ${items.length} issues · ${items.reduce((a, i) => a + (i.estimate ?? 0), 0)} pts`}
              action={<Badge tone={s.state === 'active' ? 'success' : 'neutral'}>{s.state === 'active' ? 'Active' : 'Planned'}</Badge>} />
          )
        })}
        <Section title="Backlog" meta={`${backlog.length} issues`} items={backlog}
          action={next && backlog[0] && (
            <Button size="xs" onClick={() => { updateIssue(backlog[0].id, { sprintId: next.id, statusId: 's-todo' }); toast.success(`${backlog[0].key} moved to ${next.name}`) }}>
              Move top issue to {next.name}
            </Button>
          )} />
      </div>
    </Page>
  )
}

/* -------------------------------- Sprints -------------------------------- */
export function Sprints() {
  const project = useRouteProject()
  const { db } = useStore()
  const sprints = db.sprints.filter((s) => s.projectId === project.id).reverse()
  return (
    <Page title="Sprints" description={project.name} actions={<Button variant="primary" onClick={() => toast('Sprint created (mock)')}><Plus />Create sprint</Button>}>
      <div className="grid gap-3 md:grid-cols-2">
        {sprints.map((s) => {
          const st = sprintStats(db, s)
          return (
            <Card key={s.id} className="p-4">
              <div className="flex items-center gap-2">
                <span className="text-[14px] font-semibold">{s.name}</span>
                <Badge tone={s.state === 'active' ? 'success' : s.state === 'planned' ? 'info' : 'neutral'} className="capitalize">{s.state}</Badge>
                <span className="ml-auto text-xs text-fg-3">{formatDate(s.startDate)} – {formatDate(s.endDate)}</span>
              </div>
              <p className="mt-1.5 text-[13px] text-fg-2">{s.goal}</p>
              <div className="mt-3 flex justify-between text-xs text-fg-3"><span>{st.count} issues</span><span>{st.done}/{st.total} pts</span></div>
              <Progress value={st.pct} className="mt-1" />
              <div className="mt-3 flex justify-end">
                {s.state === 'active' && <Button size="sm" onClick={() => toast('Sprint completed (mock)')}>Complete sprint</Button>}
                {s.state === 'planned' && <Button size="sm" variant="primary" onClick={() => toast('Sprint started (mock)')}>Start sprint</Button>}
              </div>
            </Card>
          )
        })}
        {!sprints.length && <Card className="p-8 text-center text-[13px] text-fg-3">This is a Kanban project — no sprints.</Card>}
      </div>
    </Page>
  )
}

/* ------------------------------- Timeline -------------------------------- */
export function Timeline() {
  const project = useRouteProject()
  const { db } = useStore()
  const { openIssue } = useUi()
  const epics = db.issues.filter((i) => i.projectId === project.id && i.type === 'epic' && i.startDate && i.dueDate)
  const milestones = db.milestones.filter((m) => m.projectId === project.id)
  const today = new Date().setHours(0, 0, 0, 0)
  const start = today - 56 * DAY
  const span = 140 * DAY
  const pct = (iso: string | number) => ((+new Date(iso) - start) / span) * 100
  const weeks = Array.from({ length: 20 }, (_, w) => start + w * 7 * DAY)
  const progress = (epicId: string) => {
    const kids = db.issues.filter((i) => i.epicId === epicId && i.type !== 'subtask')
    return kids.length ? kids.filter((k) => isDone(db, k)).length / kids.length : 0
  }

  return (
    <Page title="Timeline" description={`${project.name} · epics, milestones and dependencies`}>
      <Card className="overflow-x-auto">
        <div className="min-w-[900px]">
          <div className="grid grid-cols-[220px_1fr] border-b border-line text-[11px] text-fg-3">
            <div className="px-3 py-2 font-medium uppercase tracking-wider">Epic</div>
            <div className="relative h-8">
              {weeks.map((w) => <span key={w} className="absolute top-2" style={{ left: `${pct(w)}%` }}>{formatDate(new Date(w).toISOString())}</span>)}
            </div>
          </div>
          {epics.map((e) => {
            const p = progress(e.id)
            const blockedBy = db.dependencies.find((d) => d.toId === e.id)
            return (
              <div key={e.id} className="grid grid-cols-[220px_1fr] border-b border-line last:border-0">
                <button onClick={() => openIssue(e.id)} className="flex items-center gap-2 px-3 py-3 text-left text-[13px] hover:text-primary"><IssueTypeIcon type="epic" size={14} /><span className="truncate">{e.title}</span></button>
                <div className="relative">
                  {weeks.map((w) => <span key={w} className="absolute inset-y-0 w-px bg-line/60" style={{ left: `${pct(w)}%` }} />)}
                  <div className="absolute top-1/2 h-6 -translate-y-1/2 overflow-hidden rounded-md text-[11px] font-medium text-white shadow-sm"
                    style={{ left: `${pct(e.startDate!)}%`, width: `${pct(e.dueDate!) - pct(e.startDate!)}%`, background: `color-mix(in oklab, ${project.color} 45%, transparent)` }}
                    title={`${formatDate(e.startDate!)} – ${formatDate(e.dueDate!)} · ${Math.round(p * 100)}% done${blockedBy ? ' · has a dependency' : ''}`}>
                    <div className="h-full" style={{ width: `${p * 100}%`, background: project.color }} />
                    <span className="absolute inset-0 flex items-center px-2">{Math.round(p * 100)}%{blockedBy && ' · ⛓'}</span>
                  </div>
                </div>
              </div>
            )
          })}
          <div className="relative grid grid-cols-[220px_1fr] border-t border-line bg-subtle/40">
            <div className="px-3 py-3 text-[11px] font-medium uppercase tracking-wider text-fg-3">Milestones</div>
            <div className="relative h-11">
              {milestones.map((m) => (
                <span key={m.id} className="absolute top-2 flex -translate-x-1.5 items-center gap-1.5 whitespace-nowrap text-[11px] text-fg-2" style={{ left: `${pct(m.date)}%` }}>
                  <span className={cn('size-3 rotate-45 rounded-[2px]', m.done ? 'bg-success' : 'bg-warning')} />{m.name}
                </span>
              ))}
            </div>
            <span className="pointer-events-none absolute -top-[2000px] bottom-0 w-0.5 bg-danger/70" style={{ left: `calc(220px + (100% - 220px) * ${pct(today) / 100})` }} />
          </div>
        </div>
      </Card>
      <div className="mt-3"><Legend items={[{ label: 'Done', color: project.color }, { label: 'Remaining', color: `color-mix(in oklab, ${project.color} 45%, transparent)` }, { label: 'Today', color: 'var(--danger)' }]} /></div>
    </Page>
  )
}

/* -------------------------------- Reports -------------------------------- */
export function Reports() {
  const project = useRouteProject()
  const { db } = useStore()
  const sprint = db.sprints.find((s) => s.projectId === project.id && s.state === 'active')
  const done = db.sprints.filter((s) => s.projectId === project.id && s.state === 'completed')

  let days: { label: string; ideal: number; remaining: number | null }[] = []
  if (sprint) {
    const items = db.issues.filter((i) => i.sprintId === sprint.id && i.type !== 'subtask')
    const total = items.reduce((a, i) => a + (i.estimate ?? 0), 0)
    const s = +new Date(sprint.startDate)
    days = Array.from({ length: 15 }, (_, d) => {
      const t = s + d * DAY
      const burned = items.filter((i) => i.completedAt && +new Date(i.completedAt) <= t).reduce((a, i) => a + (i.estimate ?? 0), 0)
      return { label: formatDate(new Date(t).toISOString()), ideal: total - (total * d) / 14, remaining: t <= Date.now() ? total - burned : null }
    })
  }
  const velocity = [...done, ...(sprint ? [sprint] : [])].map((s) => {
    const st = sprintStats(db, s)
    return { label: s.name.split(' ').at(-1)!, values: [s.committedPoints ?? st.total, st.done] }
  })
  const epics = db.issues.filter((i) => i.projectId === project.id && i.type === 'epic')

  return (
    <Page title="Reports" description={project.name}>
      {!sprint ? <Card className="p-8 text-center text-[13px] text-fg-3">No sprint data for this Kanban project.</Card> : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader title={`Burndown · ${sprint.name}`} actions={<Legend items={[{ label: 'Remaining', color: 'var(--primary)' }, { label: 'Ideal', color: 'var(--fg-3)', dashed: true }]} />} />
            <CardBody><BurndownChart days={days} /></CardBody>
          </Card>
          <Card>
            <CardHeader title="Velocity" description="Story points per sprint" actions={<Legend items={[{ label: 'Committed', color: 'var(--line-strong)' }, { label: 'Completed', color: 'var(--primary)' }]} />} />
            <CardBody><BarChart data={velocity} series={[{ label: 'Committed', color: 'var(--line-strong)' }, { label: 'Completed', color: 'var(--primary)' }]} height={220} /></CardBody>
          </Card>
          <Card className="lg:col-span-2">
            <CardHeader title="Epic progress" />
            <CardBody className="space-y-3">
              {epics.map((e) => {
                const kids = db.issues.filter((i) => i.epicId === e.id && i.type !== 'subtask')
                const p = kids.length ? kids.filter((k) => isDone(db, k)).length / kids.length : 0
                return (
                  <div key={e.id} className="grid grid-cols-[minmax(0,240px)_1fr_48px] items-center gap-3 text-[13px]">
                    <span className="truncate">{e.title}</span><Progress value={p} color={project.color} /><span className="text-right text-xs text-fg-2 tabular">{Math.round(p * 100)}%</span>
                  </div>
                )
              })}
            </CardBody>
          </Card>
        </div>
      )}
    </Page>
  )
}
