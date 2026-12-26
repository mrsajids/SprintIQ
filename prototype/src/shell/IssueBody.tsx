// The issue detail content, shared by every layout (drawer, modal, full page, split view).
import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { Dialog as D } from 'radix-ui'
import {
  AlignLeft, CalendarDays, ChevronRight, CircleDot, Clock, Hash, Link2, ListChecks, Maximize2, MessageSquare, Plus, Tag, Timer, User, X,
} from 'lucide-react'
import { toast } from 'sonner'
import { useStore } from '@/store/store'
import { useUi } from '@/store/ui'
import { isDone } from '@/store/selectors'
import type { Issue, Priority } from '@/mock/types'
import { cn, formatDate, timeAgo } from '@/lib/utils'
import {
  Avatar, Button, IssueTypeIcon, Picker, PriorityIcon, PRIORITY_META, PropertyChip, STATUS_COLOR, StatusIcon, Tooltip, TYPE_META,
} from '@/design/ui'

export type BodyMode = 'drawer' | 'modal' | 'page' | 'split'

/* ------------------------------ Small parts ------------------------------ */

const ghostChip = 'h-7 max-w-full border-transparent bg-transparent px-1.5 shadow-none hover:border-transparent hover:bg-subtle data-[state=open]:bg-subtle'

function SectionTitle({ icon, children, aside }: { icon: ReactNode; children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center gap-2">
      <span className="text-fg-3 [&_svg]:size-4">{icon}</span>
      <h3 className="text-[13px] font-semibold text-fg">{children}</h3>
      {aside && <div className="ml-auto flex items-center gap-2">{aside}</div>}
    </div>
  )
}

function Row({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="grid min-h-8 grid-cols-[112px_minmax(0,1fr)] items-center gap-2 text-[13px]">
      <span className="flex items-center gap-2 text-fg-3 [&_svg]:size-3.5">{icon}{label}</span>
      <div className="min-w-0">{children}</div>
    </div>
  )
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <div className="mb-1 text-[11px] font-medium uppercase tracking-wider text-fg-3">{title}</div>
      <div className="space-y-0.5">{children}</div>
    </div>
  )
}

/** Renders the mock descriptions as headings, bullet and numbered lists. */
function RichText({ text }: { text: string }) {
  const blocks = text.split(/\n\s*\n/)
  return (
    <div className="space-y-4 text-[13.5px] leading-relaxed text-fg-2">
      {blocks.map((block, bi) => {
        const lines = block.split('\n')
        const isHeading = lines.length > 1 && !/^(- |\d+\. )/.test(lines[0])
        const body = isHeading ? lines.slice(1) : lines
        const bullets = body.every((l) => l.startsWith('- '))
        const numbered = body.every((l) => /^\d+\. /.test(l))
        return (
          <div key={bi}>
            {isHeading && <h4 className="mb-1.5 text-[13px] font-semibold text-fg">{lines[0]}</h4>}
            {bullets ? (
              <ul className="space-y-1">
                {body.map((l, i) => (
                  <li key={i} className="flex gap-2.5"><span className="mt-[9px] size-1 shrink-0 rounded-full bg-fg-3" />{l.slice(2)}</li>
                ))}
              </ul>
            ) : numbered ? (
              <ol className="space-y-1">
                {body.map((l, i) => (
                  <li key={i} className="flex gap-2.5"><span className="w-4 shrink-0 text-right font-medium text-fg-3 tabular">{i + 1}.</span>{l.replace(/^\d+\. /, '')}</li>
                ))}
              </ol>
            ) : (
              body.map((l, i) => <p key={i}>{l}</p>)
            )}
          </div>
        )
      })}
    </div>
  )
}

function ProgressRing({ value, size = 18 }: { value: number; size?: number }) {
  const r = (size - 3) / 2
  const c = 2 * Math.PI * r
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--muted)" strokeWidth="2.5" />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--success)" strokeWidth="2.5" strokeLinecap="round"
        strokeDasharray={`${c * value} ${c}`} className="transition-[stroke-dasharray] duration-700 ease-out-expo" />
    </svg>
  )
}

/* --------------------------------- Body ---------------------------------- */

export function IssueBody({ issue, mode, onClose }: { issue: Issue; mode: BodyMode; onClose?: () => void }) {
  const { db, lk, me, updateIssue, mutate } = useStore()
  const { openIssue } = useUi()
  const navigate = useNavigate()
  const [comment, setComment] = useState('')
  const overlay = mode === 'drawer' || mode === 'modal'
  const wide = mode === 'modal' || mode === 'page'
  const Title = overlay ? D.Title : 'h1'

  const project = lk.project.get(issue.projectId)!
  const status = lk.status.get(issue.statusId)!
  const epic = issue.epicId && issue.epicId !== issue.id ? lk.issue.get(issue.epicId) : undefined
  const parent = issue.parentId ? lk.issue.get(issue.parentId) : undefined
  const sprint = issue.sprintId ? lk.sprint.get(issue.sprintId) : undefined
  const assignee = issue.assigneeId ? lk.member.get(issue.assigneeId) : null
  const reporter = lk.member.get(issue.reporterId)
  const children = db.issues
    .filter((i) => (issue.type === 'epic' ? i.epicId === issue.id && i.type !== 'subtask' : i.parentId === issue.id))
    .sort((a, b) => a.rank - b.rank)
  const doneKids = children.filter((c) => isDone(db, c)).length
  const comments = db.comments.filter((c) => c.issueId === issue.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  const showChildren = issue.type === 'epic' || issue.type === 'story' || children.length > 0
  const childLabel = issue.type === 'epic' ? 'Issues in this epic' : 'Subtasks'
  const statusColor = STATUS_COLOR[status.category]

  // Links inside the full page navigate between pages; elsewhere they swap the panel content.
  const go = (id: string) => (mode === 'page' ? navigate(`/issues/${lk.issue.get(id)!.key}`) : openIssue(id))

  const postComment = () => {
    if (!comment.trim()) return
    mutate((d) => ({
      ...d,
      comments: [...d.comments, { id: `c-${Date.now()}`, issueId: issue.id, authorId: me.id, body: comment.trim(), createdAt: new Date().toISOString() }],
    }))
    setComment('')
  }

  const statusPicker = (
    <Picker value={issue.statusId} onChange={(v) => updateIssue(issue.id, { statusId: v })}
      items={db.workflow.statuses.map((s) => ({ value: s.id, label: s.name, icon: <StatusIcon category={s.category} /> }))}>
      <button
        className="inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[12.5px] font-semibold transition-all hover:brightness-110 data-[state=open]:ring-2"
        style={{ background: `color-mix(in oklab, ${statusColor} 14%, transparent)`, color: statusColor, ['--tw-ring-color' as string]: `color-mix(in oklab, ${statusColor} 35%, transparent)` }}
      >
        <StatusIcon category={status.category} />
        {status.name}
        <ChevronRight className="size-3 rotate-90 opacity-70" />
      </button>
    </Picker>
  )

  const properties = (
    <div className="space-y-5">
      <Group title="Properties">
        <Row icon={<CircleDot />} label="Status">
          <Picker value={issue.statusId} onChange={(v) => updateIssue(issue.id, { statusId: v })}
            items={db.workflow.statuses.map((s) => ({ value: s.id, label: s.name, icon: <StatusIcon category={s.category} /> }))}>
            <PropertyChip className={ghostChip} icon={<StatusIcon category={status.category} />} label={status.name} />
          </Picker>
        </Row>
        <Row icon={<Hash />} label="Priority">
          <Picker value={issue.priority} onChange={(v) => updateIssue(issue.id, { priority: v })}
            items={(Object.keys(PRIORITY_META) as Priority[]).map((p) => ({ value: p, label: PRIORITY_META[p].label, icon: <PriorityIcon priority={p} /> }))}>
            <PropertyChip className={ghostChip} icon={<PriorityIcon priority={issue.priority} />} label={PRIORITY_META[issue.priority].label} />
          </Picker>
        </Row>
        <Row icon={<User />} label="Assignee">
          <Picker value={issue.assigneeId ?? 'none'} onChange={(v) => updateIssue(issue.id, { assigneeId: v === 'none' ? null : v })}
            items={[{ value: 'none', label: 'Unassigned', icon: <Avatar member={null} size="sm" /> },
              ...project.memberIds.map((id) => lk.member.get(id)!).map((m) => ({ value: m.id, label: m.name, icon: <Avatar member={m} size="sm" /> }))]}>
            <PropertyChip className={ghostChip} icon={<Avatar member={assignee} size="sm" />} label={assignee?.name ?? 'Unassigned'} muted={!assignee} />
          </Picker>
        </Row>
        <Row icon={<User />} label="Reporter">
          <span className="flex items-center gap-1.5 px-1.5"><Avatar member={reporter} size="sm" />{reporter?.name}</span>
        </Row>
      </Group>

      <Group title="Planning">
        <Row icon={<Timer />} label="Sprint"><span className="px-1.5">{sprint ? sprint.name : issue.type === 'epic' ? '—' : <span className="text-fg-3">Backlog</span>}</span></Row>
        <Row icon={<Hash />} label="Estimate">
          <span className="px-1.5">{issue.estimate != null ? <span className="inline-flex h-5 items-center rounded-full bg-subtle px-2 text-xs font-medium tabular">{issue.estimate} pts</span> : <span className="text-fg-3">None</span>}</span>
        </Row>
        {(epic || parent) && (
          <Row icon={<Link2 />} label={parent ? 'Parent' : 'Epic'}>
            <button onClick={() => go((parent ?? epic)!.id)} className="flex max-w-full items-center gap-1.5 rounded-md px-1.5 py-1 hover:bg-subtle">
              <IssueTypeIcon type={(parent ?? epic)!.type} size={14} /><span className="truncate">{(parent ?? epic)!.title}</span>
            </button>
          </Row>
        )}
        <Row icon={<Tag />} label="Labels">
          <div className="flex flex-wrap gap-1 px-1.5">
            {issue.labels.length ? issue.labels.map((id) => {
              const l = db.labels.find((x) => x.id === id)
              return l && <span key={id} className="inline-flex h-5 items-center gap-1 rounded-full border border-line bg-surface px-2 text-[11px] text-fg-2"><span className="size-1.5 rounded-full" style={{ background: l.color }} />{l.name}</span>
            }) : <span className="text-fg-3">None</span>}
          </div>
        </Row>
      </Group>

      <Group title="Dates">
        {issue.startDate && <Row icon={<CalendarDays />} label="Start"><span className="px-1.5">{formatDate(issue.startDate, { month: 'short', day: 'numeric', year: 'numeric' })}</span></Row>}
        {issue.dueDate && <Row icon={<CalendarDays />} label="Due"><span className="px-1.5">{formatDate(issue.dueDate, { month: 'short', day: 'numeric', year: 'numeric' })}</span></Row>}
        <Row icon={<Clock />} label="Created"><span className="px-1.5 text-fg-2">{timeAgo(issue.createdAt)}</span></Row>
        <Row icon={<Clock />} label="Updated"><span className="px-1.5 text-fg-2">{timeAgo(issue.updatedAt)}</span></Row>
      </Group>
    </div>
  )

  // Narrow layouts (drawer, split): a compact two-column summary instead of the full sidebar.
  const Cell = ({ label, children }: { label: string; children: ReactNode }) => (
    <div className="min-w-0">
      <div className="mb-0.5 px-1.5 text-[11px] font-medium uppercase tracking-wider text-fg-3">{label}</div>
      {children}
    </div>
  )
  const compact = (
    <div className="grid grid-cols-2 gap-x-4 gap-y-3">
      <Cell label="Assignee">
        <Picker value={issue.assigneeId ?? 'none'} onChange={(v) => updateIssue(issue.id, { assigneeId: v === 'none' ? null : v })}
          items={[{ value: 'none', label: 'Unassigned', icon: <Avatar member={null} size="sm" /> },
            ...project.memberIds.map((id) => lk.member.get(id)!).map((m) => ({ value: m.id, label: m.name, icon: <Avatar member={m} size="sm" /> }))]}>
          <PropertyChip className={ghostChip} icon={<Avatar member={assignee} size="sm" />} label={assignee?.name ?? 'Unassigned'} muted={!assignee} />
        </Picker>
      </Cell>
      <Cell label="Priority">
        <Picker value={issue.priority} onChange={(v) => updateIssue(issue.id, { priority: v })}
          items={(Object.keys(PRIORITY_META) as Priority[]).map((p) => ({ value: p, label: PRIORITY_META[p].label, icon: <PriorityIcon priority={p} /> }))}>
          <PropertyChip className={ghostChip} icon={<PriorityIcon priority={issue.priority} />} label={PRIORITY_META[issue.priority].label} />
        </Picker>
      </Cell>
      <Cell label="Sprint"><div className="truncate px-1.5 text-[13px]">{sprint ? sprint.name : <span className="text-fg-3">{issue.type === 'epic' ? '—' : 'Backlog'}</span>}</div></Cell>
      <Cell label="Estimate"><div className="px-1.5 text-[13px]">{issue.estimate != null ? `${issue.estimate} pts` : <span className="text-fg-3">None</span>}</div></Cell>
      {issue.dueDate && <Cell label="Due"><div className="px-1.5 text-[13px]">{formatDate(issue.dueDate, { month: 'short', day: 'numeric', year: 'numeric' })}</div></Cell>}
      {issue.labels.length > 0 && (
        <Cell label="Labels">
          <div className="flex flex-wrap gap-1 px-1.5">
            {issue.labels.map((id) => {
              const l = db.labels.find((x) => x.id === id)
              return l && <span key={id} className="inline-flex h-5 items-center gap-1 rounded-full border border-line bg-surface px-2 text-[11px] text-fg-2"><span className="size-1.5 rounded-full" style={{ background: l.color }} />{l.name}</span>
            })}
          </div>
        </Cell>
      )}
    </div>
  )

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Top bar: breadcrumb + actions */}
      <div className="flex h-12 shrink-0 items-center gap-1.5 border-b border-line px-4 text-[12.5px] text-fg-2">
        <span className="font-medium text-fg-2">{project.name}</span>
        {epic && (<><ChevronRight className="size-3.5 shrink-0 text-fg-3" /><button onClick={() => go(epic.id)} className="flex min-w-0 items-center gap-1 rounded px-1 hover:bg-subtle hover:text-fg"><IssueTypeIcon type="epic" size={13} /><span className="truncate">{epic.title}</span></button></>)}
        {parent && (<><ChevronRight className="size-3.5 shrink-0 text-fg-3" /><button onClick={() => go(parent.id)} className="flex items-center gap-1 rounded px-1 hover:bg-subtle hover:text-fg"><IssueTypeIcon type={parent.type} size={13} />{parent.key}</button></>)}
        <ChevronRight className="size-3.5 shrink-0 text-fg-3" />
        <span className="font-mono text-fg">{issue.key}</span>
        <div className="ml-auto flex items-center gap-0.5">
          <Tooltip content="Copy link">
            <Button variant="ghost" size="icon-xs" aria-label="Copy link" onClick={() => { navigator.clipboard?.writeText(`${location.origin}/#/issues/${issue.key}`); toast.success('Link copied') }}><Link2 /></Button>
          </Tooltip>
          {mode !== 'page' && (
            <Tooltip content="Open full page">
              <Button variant="ghost" size="icon-xs" aria-label="Open full page" onClick={() => { onClose?.(); navigate(`/issues/${issue.key}`) }}><Maximize2 /></Button>
            </Tooltip>
          )}
          {onClose && <Button variant="ghost" size="icon-xs" aria-label="Close" onClick={onClose}><X /></Button>}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className={cn(wide ? 'grid lg:grid-cols-[minmax(0,1fr)_320px]' : '')}>
          {/* Main column */}
          <div className={cn('min-w-0 px-6 py-6', wide && 'lg:px-10 lg:py-8')}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex h-7 items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 text-[12.5px] font-medium text-fg-2">
                <IssueTypeIcon type={issue.type} size={14} />{TYPE_META[issue.type].label}
              </span>
              {statusPicker}
              <span className="inline-flex h-7 items-center gap-1.5 px-1 text-[12.5px] text-fg-2"><PriorityIcon priority={issue.priority} />{PRIORITY_META[issue.priority].label}</span>
            </div>
            <Title className={cn('mt-4 font-semibold leading-tight tracking-tight text-fg', wide ? 'text-[26px]' : 'text-xl')}>{issue.title}</Title>
            <p className="mt-2 text-[12.5px] text-fg-3">
              Opened {timeAgo(issue.createdAt)} by <span className="text-fg-2">{reporter?.name}</span>
              {assignee && <> · assigned to <span className="text-fg-2">{assignee.name}</span></>}
            </p>

            {!wide && <div className="mt-5 rounded-xl border border-line bg-canvas/40 p-3">{compact}</div>}

            {issue.description && (
              <section className="mt-8">
                <SectionTitle icon={<AlignLeft />}>Description</SectionTitle>
                <RichText text={issue.description} />
              </section>
            )}

            {showChildren && issue.type !== 'subtask' && (
              <section className="mt-8">
                <SectionTitle
                  icon={<ListChecks />}
                  aside={
                    <>
                      {children.length > 0 && (
                        <span className="flex items-center gap-1.5 text-xs text-fg-2 tabular">
                          <ProgressRing value={doneKids / children.length} />{doneKids} of {children.length}
                        </span>
                      )}
                      <Button variant="ghost" size="xs" onClick={() => toast('Add subtask (mock)')}><Plus />Add</Button>
                    </>
                  }
                >
                  {childLabel}
                </SectionTitle>
                <div className="overflow-hidden rounded-xl border border-line">
                  {children.length === 0 && <div className="px-4 py-5 text-center text-[13px] text-fg-3">No {childLabel.toLowerCase()} yet.</div>}
                  {children.map((c) => {
                    const st = lk.status.get(c.statusId)!
                    const done = isDone(db, c)
                    return (
                      <button key={c.id} onClick={() => go(c.id)} className="flex h-11 w-full items-center gap-3 border-b border-line px-3.5 text-left text-[13px] transition-colors last:border-0 hover:bg-subtle/60">
                        <StatusIcon category={st.category} />
                        <span className="w-16 shrink-0 font-mono text-[11px] text-fg-3">{c.key}</span>
                        <span className={cn('min-w-0 flex-1 truncate', done && 'text-fg-3 line-through decoration-fg-3/50')}>{c.title}</span>
                        <IssueTypeIcon type={c.type} size={14} />
                        <Avatar member={c.assigneeId ? lk.member.get(c.assigneeId) : null} size="sm" />
                      </button>
                    )
                  })}
                </div>
              </section>
            )}

            <section className="mt-8">
              <SectionTitle icon={<MessageSquare />} aside={<span className="text-xs text-fg-3">{comments.length} {comments.length === 1 ? 'comment' : 'comments'}</span>}>Activity</SectionTitle>
              <ol className="relative space-y-5 before:absolute before:bottom-3 before:left-[13px] before:top-3 before:w-px before:bg-line">
                <li className="relative flex items-center gap-3 text-[13px] text-fg-2">
                  <span className="flex size-[27px] shrink-0 items-center justify-center rounded-full border border-line bg-surface"><Plus className="size-3.5 text-fg-3" /></span>
                  <span><span className="font-medium text-fg">{reporter?.name}</span> created the issue <span className="text-fg-3">· {timeAgo(issue.createdAt)}</span></span>
                </li>
                {comments.map((c) => {
                  const author = lk.member.get(c.authorId)
                  return (
                    <li key={c.id} className="relative flex gap-3">
                      <Avatar member={author} size="lg" className="size-[27px] ring-4 ring-surface" />
                      <div className="min-w-0 flex-1 rounded-xl border border-line bg-surface px-3.5 py-2.5 shadow-xs">
                        <div className="text-xs"><span className="font-semibold text-fg">{author?.name}</span> <span className="text-fg-3">· {timeAgo(c.createdAt)}</span></div>
                        <p className="mt-1 text-[13.5px] leading-relaxed text-fg-2">{c.body}</p>
                      </div>
                    </li>
                  )
                })}
                <li className="relative flex gap-3">
                  <Avatar member={me} size="lg" className="size-[27px] ring-4 ring-surface" />
                  <div className="min-w-0 flex-1 rounded-xl border border-line bg-surface shadow-xs transition-[border-color,box-shadow] focus-within:border-primary focus-within:ring-3 focus-within:ring-primary/15">
                    <textarea
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      onKeyDown={(e) => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') postComment() }}
                      rows={2}
                      placeholder="Leave a comment…"
                      className="block w-full resize-none bg-transparent px-3.5 pt-2.5 text-[13.5px] text-fg outline-none placeholder:text-fg-3"
                    />
                    <div className="flex items-center justify-end gap-2 px-2.5 pb-2">
                      <span className="text-[11px] text-fg-3">Ctrl + Enter</span>
                      <Button size="xs" variant="primary" disabled={!comment.trim()} onClick={postComment}>Comment</Button>
                    </div>
                  </div>
                </li>
              </ol>
            </section>
          </div>

          {/* Side column (wide layouts) */}
          {wide && (
            <aside className="border-t border-line bg-canvas/40 px-6 py-6 lg:border-l lg:border-t-0 lg:px-6 lg:py-8">
              <div className="lg:sticky lg:top-6">{properties}</div>
            </aside>
          )}
        </div>
      </div>
    </div>
  )
}
