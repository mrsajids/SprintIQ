// The issue detail content, shared by every layout (drawer, modal, full page, split view).
import { useRef, useState, type ReactNode } from 'react'
import { CommentText, MentionTextarea, toEditable, toStored, type MentionPerson, type MentionTextareaHandle } from './mentions'
import { useNavigate } from 'react-router-dom'
import { Dialog as D } from 'radix-ui'
import { toast } from 'sonner'
import {
  AlignLeft, CalendarDays, ChevronRight, CircleDot, Clock, Hash, Layers, Link2, ListChecks, Maximize2, MessageSquare, MoreHorizontal, Pencil,
  Ban, Plus, SearchX, Tag, Timer, Trash2, User, X,
} from 'lucide-react'
import { ApiError } from '@/api'
import { cn, timeAgo } from '@/lib/utils'
import { useAuth } from '@/features/auth'
import { useWorkspaceConfig, type WorkspaceConfig } from '@/features/app-config'
import {
  useActivity, useCommentActions, useComments, useCreateIssue, useDeleteIssue, useIssue, useIssues, useSprints, useUpdateIssue,
  type ActivityRow, type Comment, type IssueDetail, type SprintRow, type UpdateIssueInput,
} from '@/features/issues'
import {
  Avatar, Button, EmptyState, IssueTypeIcon, Menu, MenuContent, MenuItem, MenuTrigger, Picker, PriorityIcon, PropertyChip, Skeleton, Spinner,
  StatusIcon, Tooltip,
} from '@/design/ui'
import { useDependencies, useDependencyActions, type DependencyRef } from '@/features/timeline'
import { formatDate } from '@/screens/common'
import { useShell } from '../shell-context'

export type BodyMode = 'drawer' | 'modal' | 'page' | 'split'

const NONE = 'none'
const ESTIMATES = [NONE, '1', '2', '3', '5', '8', '13', '21']
const ghostChip = 'h-7 max-w-full border-transparent bg-transparent px-1.5 shadow-none hover:border-transparent hover:bg-subtle data-[state=open]:bg-subtle'
const errorText = (e: unknown) => (e instanceof ApiError ? e.message : 'Something went wrong')

/* ------------------------------ Small parts ------------------------------ */

/** What the signed-in user may do to this issue. */
interface Access { edit: boolean; create: boolean; comment: boolean; remove: boolean; moderate: boolean }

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

function Cell({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="mb-0.5 px-1.5 text-[11px] font-medium uppercase tracking-wider text-fg-3">{label}</div>
      {children}
    </div>
  )
}

/** Plain-text descriptions: blank lines split paragraphs; "- " and "1. " lines become lists. */
function RichText({ text }: { text: string }) {
  return (
    <div className="space-y-3 whitespace-pre-wrap text-[13.5px] leading-relaxed text-fg-2">
      {text.split(/\n\s*\n/).map((block, bi) => {
        const lines = block.split('\n')
        if (lines.every((l) => l.startsWith('- '))) {
          return <ul key={bi} className="space-y-1">{lines.map((l, i) => <li key={i} className="flex gap-2.5"><span className="mt-[9px] size-1 shrink-0 rounded-full bg-fg-3" />{l.slice(2)}</li>)}</ul>
        }
        if (lines.every((l) => /^\d+\. /.test(l))) {
          return <ol key={bi} className="space-y-1">{lines.map((l, i) => <li key={i} className="flex gap-2.5"><span className="w-4 shrink-0 text-right font-medium text-fg-3 tabular">{i + 1}.</span>{l.replace(/^\d+\. /, '')}</li>)}</ol>
        }
        return <p key={bi}>{block}</p>
      })}
    </div>
  )
}

function ProgressRing({ value, size = 18 }: { value: number; size?: number }) {
  const r = (size - 3) / 2
  const c = 2 * Math.PI * r
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--muted)" strokeWidth="2.5" />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--success)" strokeWidth="2.5" strokeLinecap="round"
        strokeDasharray={`${c * value} ${c}`} className="transition-[stroke-dasharray] duration-700 ease-out-expo" />
    </svg>
  )
}

/* ------------------------------ Editable fields ------------------------------ */

interface FieldProps {
  issue: IssueDetail
  config: WorkspaceConfig
  save: (patch: UpdateIssueInput) => void
}

function workflowOf(issue: IssueDetail, config: WorkspaceConfig, workflowId: string | undefined) {
  return config.workflows.find((w) => w.id === workflowId) ?? config.workflows.find((w) => w.statuses.some((s) => s.id === issue.statusId)) ?? config.workflows[0]
}

function StatusField({ issue, config, save, workflowId, pill }: FieldProps & { workflowId?: string; pill?: boolean }) {
  const statuses = workflowOf(issue, config, workflowId).statuses
  const color = issue.statusColor
  return (
    <Picker value={issue.statusId} onChange={(v) => save({ statusId: v })}
      items={statuses.map((s) => ({ value: s.id, label: s.name, icon: <StatusIcon category={s.category} color={s.color} /> }))}>
      {pill ? (
        <button
          className="inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[12.5px] font-semibold transition-all hover:brightness-110 data-[state=open]:ring-2"
          style={{ background: `color-mix(in oklab, ${color} 14%, transparent)`, color, ['--tw-ring-color' as string]: `color-mix(in oklab, ${color} 35%, transparent)` }}
        >
          <StatusIcon category={issue.statusCategory} color={color} />
          {issue.statusName}
          <ChevronRight className="size-3 rotate-90 opacity-70" />
        </button>
      ) : (
        <PropertyChip className={ghostChip} icon={<StatusIcon category={issue.statusCategory} color={color} />} label={issue.statusName} />
      )}
    </Picker>
  )
}

function PriorityField({ issue, config, save }: FieldProps) {
  return (
    <Picker value={issue.priority?.id ?? NONE} onChange={(v) => save({ priorityId: v === NONE ? null : v })}
      items={[...config.priorities.map((p) => ({ value: p.id, label: p.name, icon: <PriorityIcon priority={p} /> })), { value: NONE, label: 'No priority', icon: <PriorityIcon priority={null} /> }]}>
      <PropertyChip className={ghostChip} icon={<PriorityIcon priority={issue.priority} />} label={issue.priority?.name ?? 'No priority'} muted={!issue.priority} />
    </Picker>
  )
}

function AssigneeField({ issue, config, save }: FieldProps) {
  return (
    <Picker value={issue.assignee?.id ?? NONE} onChange={(v) => save({ assigneeId: v === NONE ? null : v })} placeholder="Assign to…"
      items={[
        { value: NONE, label: 'Unassigned', icon: <Avatar member={null} size="sm" /> },
        ...config.members.map((m) => ({ value: m.id, label: m.name, icon: <Avatar member={m} size="sm" />, hint: m.title ?? undefined, keywords: m.email })),
      ]}>
      <PropertyChip className={ghostChip} icon={<Avatar member={issue.assignee} size="sm" />} label={issue.assignee?.name ?? 'Unassigned'} muted={!issue.assignee} />
    </Picker>
  )
}

function TypeField({ issue, config, save }: FieldProps) {
  const chip = (
    <span className="inline-flex h-7 items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 text-[12.5px] font-medium text-fg-2">
      <IssueTypeIcon type={issue.type} size={14} />{issue.type.name}
    </span>
  )
  // A subtask's type is tied to having a parent, so it is not switchable here.
  if (issue.type.level === 'SUBTASK') return chip
  const types = config.issueTypes.filter((t) => t.level !== 'SUBTASK')
  return (
    <Picker value={issue.type.id} onChange={(v) => save({ typeId: v })} items={types.map((t) => ({ value: t.id, label: t.name, icon: <IssueTypeIcon type={t} size={14} /> }))}>
      <button className="rounded-full transition-colors hover:bg-subtle">{chip}</button>
    </Picker>
  )
}

function SprintField({ issue, save, sprints }: Omit<FieldProps, 'config'> & { sprints: SprintRow[] }) {
  if (issue.type.level === 'EPIC') return <span className="px-1.5 text-fg-3">—</span>
  const open = sprints.filter((s) => s.status !== 'COMPLETED' || s.id === issue.sprintId)
  return (
    <Picker value={issue.sprintId ?? NONE} onChange={(v) => save({ sprintId: v === NONE ? null : v })}
      items={[{ value: NONE, label: 'Backlog' }, ...open.map((s) => ({ value: s.id, label: s.name, hint: s.status === 'ACTIVE' ? 'Active' : s.status === 'PLANNED' ? 'Planned' : 'Done' }))]}>
      <PropertyChip className={ghostChip} icon={<Timer className="size-3.5 text-fg-3" />} label={issue.sprint?.name ?? 'Backlog'} muted={!issue.sprint} />
    </Picker>
  )
}

function EstimateField({ issue, save }: Omit<FieldProps, 'config'>) {
  const value = issue.estimate == null ? NONE : String(issue.estimate)
  const items = ESTIMATES.includes(value) ? ESTIMATES : [...ESTIMATES, value]
  return (
    <Picker value={value} onChange={(v) => save({ estimate: v === NONE ? null : Number(v) })} width={180}
      items={items.map((v) => ({ value: v, label: v === NONE ? 'No estimate' : `${v} points` }))}>
      <PropertyChip className={ghostChip} icon={<Hash className="size-3.5 text-fg-3" />} label={issue.estimate != null ? `${issue.estimate} pts` : 'None'} muted={issue.estimate == null} />
    </Picker>
  )
}

function LabelsField({ issue, config, save }: FieldProps) {
  return (
    <Picker multiple value={issue.labels.map((l) => l.id)} onChange={(ids) => save({ labelIds: ids })} placeholder="Labels…" emptyText="No labels in this workspace"
      items={config.labels.map((l) => ({ value: l.id, label: l.name, icon: <span className="size-2 rounded-full" style={{ background: l.color }} /> }))}>
      <button className={cn('flex min-h-7 max-w-full flex-wrap items-center gap-1 rounded-md px-1.5 py-1 text-left hover:bg-subtle data-[state=open]:bg-subtle')}>
        {issue.labels.length ? issue.labels.map((l) => (
          <span key={l.id} className="inline-flex h-5 items-center gap-1 rounded-full border border-line bg-surface px-2 text-[11px] text-fg-2">
            <span className="size-1.5 rounded-full" style={{ background: l.color }} />{l.name}
          </span>
        )) : <span className="text-[13px] text-fg-3">None</span>}
      </button>
    </Picker>
  )
}

function EpicField({ issue, save, epics, go }: Omit<FieldProps, 'config'> & { epics: { id: string; key: string; title: string }[]; go: (key: string) => void }) {
  if (issue.type.level !== 'STANDARD') return null
  return (
    <div className="flex min-w-0 items-center gap-0.5">
      <Picker value={issue.epic?.id ?? NONE} onChange={(v) => save({ epicId: v === NONE ? null : v })} placeholder="Find an epic…"
        items={[{ value: NONE, label: 'No epic' }, ...epics.map((e) => ({ value: e.id, label: e.title, hint: e.key }))]}>
        <PropertyChip className={ghostChip} icon={<Layers className="size-3.5 text-fg-3" />} label={issue.epic?.title ?? 'No epic'} muted={!issue.epic} />
      </Picker>
      {issue.epic && (
        <Tooltip content={`Open ${issue.epic.key}`}>
          <Button variant="ghost" size="icon-xs" aria-label={`Open ${issue.epic.key}`} onClick={() => go(issue.epic!.key)}><ChevronRight /></Button>
        </Tooltip>
      )}
    </div>
  )
}

function DateField({ value, onChange, label }: { value: string | null; onChange: (v: string | null) => void; label: string }) {
  return (
    <input
      type="date"
      aria-label={label}
      value={value?.slice(0, 10) ?? ''}
      onChange={(e) => onChange(e.target.value || null)}
      className="h-7 w-full max-w-[170px] rounded-md bg-transparent px-1.5 text-[13px] text-fg outline-none hover:bg-subtle focus:bg-subtle [color-scheme:light] dark:[color-scheme:dark]"
    />
  )
}

/* ------------------------------ Title & description ------------------------------ */

function TitleEditor({ issue, save, wide, overlay, readOnly }: { issue: IssueDetail; save: FieldProps['save']; wide: boolean; overlay: boolean; readOnly: boolean }) {
  const [draft, setDraft] = useState<string | null>(null)
  const Title = overlay ? D.Title : 'h1'
  const cls = cn('font-semibold leading-tight tracking-tight text-fg', wide ? 'text-[26px]' : 'text-xl')
  const commit = () => {
    const next = draft?.trim()
    if (next && next !== issue.title) save({ title: next })
    setDraft(null)
  }
  if (readOnly) return <Title className={cn(cls, 'mt-4')}>{issue.title}</Title>
  if (draft === null) {
    return (
      <Title className={cn(cls, 'mt-4 -mx-1.5 cursor-text rounded-md px-1.5 hover:bg-subtle/60')} onClick={() => setDraft(issue.title)} title="Click to edit">
        {issue.title}
      </Title>
    )
  }
  return (
    <>
      {overlay && <D.Title className="sr-only">{issue.title}</D.Title>}
      <textarea
        autoFocus
        rows={2}
        value={draft}
        maxLength={500}
        aria-label="Title"
        onChange={(e) => setDraft(e.target.value.replace(/\n/g, ' '))}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { e.preventDefault(); commit() }
          if (e.key === 'Escape') { e.stopPropagation(); setDraft(null) }
        }}
        className={cn(cls, 'mt-4 -mx-1.5 block w-[calc(100%+0.75rem)] resize-none rounded-md bg-subtle/60 px-1.5 outline-none ring-2 ring-primary/30')}
      />
    </>
  )
}

function DescriptionEditor({ issue, save, readOnly }: { issue: IssueDetail; save: FieldProps['save']; readOnly: boolean }) {
  const [draft, setDraft] = useState<string | null>(null)
  const commit = () => {
    const next = draft?.trim() ?? ''
    if (next !== (issue.description ?? '')) save({ description: next || null })
    setDraft(null)
  }
  return (
    <section className="mt-8">
      <SectionTitle icon={<AlignLeft />} aside={!readOnly && draft === null && issue.description ? <Button variant="ghost" size="xs" onClick={() => setDraft(issue.description ?? '')}><Pencil />Edit</Button> : undefined}>
        Description
      </SectionTitle>
      {draft !== null ? (
        <div className="rounded-xl border border-primary bg-surface ring-3 ring-primary/15">
          <textarea
            autoFocus
            rows={8}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') commit()
              if (e.key === 'Escape') { e.stopPropagation(); setDraft(null) }
            }}
            placeholder="What needs to happen, and why? Blank lines start paragraphs; “- ” starts a list."
            aria-label="Description"
            className="block w-full resize-y bg-transparent px-3.5 pt-2.5 text-[13.5px] leading-relaxed text-fg outline-none placeholder:text-fg-3"
          />
          <div className="flex items-center justify-end gap-2 px-2.5 pb-2">
            <span className="mr-auto text-[11px] text-fg-3">Ctrl + Enter to save · Esc to cancel</span>
            <Button size="xs" variant="ghost" onClick={() => setDraft(null)}>Cancel</Button>
            <Button size="xs" variant="primary" onClick={commit}>Save</Button>
          </div>
        </div>
      ) : issue.description ? (
        <RichText text={issue.description} />
      ) : readOnly ? (
        <p className="text-[13px] text-fg-3">No description.</p>
      ) : (
        <button onClick={() => setDraft('')} className="w-full rounded-lg border border-dashed border-line px-3.5 py-3 text-left text-[13px] text-fg-3 transition-colors hover:border-line-strong hover:text-fg-2">
          Add a description…
        </button>
      )}
    </section>
  )
}

/* ------------------------------ Children ------------------------------ */

function ChildrenSection({ issue, config, go, canCreate }: { issue: IssueDetail; config: WorkspaceConfig; go: (key: string) => void; canCreate: boolean }) {
  const { workspace } = useShell()
  const create = useCreateIssue(workspace?.id)
  const [title, setTitle] = useState<string | null>(null)
  const isEpic = issue.type.level === 'EPIC'
  if (issue.type.level === 'SUBTASK') return null

  const items = isEpic ? issue.children : issue.subtasks
  const subtaskType = config.issueTypes.find((t) => t.level === 'SUBTASK')
  const canAdd = canCreate && (isEpic || !!subtaskType)
  const done = items.filter((c) => c.statusCategory === 'DONE' || c.statusCategory === 'CANCELED').length
  const label = isEpic ? 'Issues in this epic' : 'Subtasks'

  const add = () => {
    const text = title?.trim()
    if (!text) return setTitle(null)
    create.mutate(
      isEpic ? { projectId: issue.projectId, title: text, epicId: issue.id } : { projectId: issue.projectId, title: text, typeId: subtaskType!.id, parentId: issue.id },
      { onSuccess: () => setTitle(''), onError: (e) => toast.error(errorText(e)) },
    )
  }

  return (
    <section className="mt-8">
      <SectionTitle
        icon={<ListChecks />}
        aside={
          <>
            {items.length > 0 && (
              <span className="flex items-center gap-1.5 text-xs text-fg-2 tabular"><ProgressRing value={done / items.length} />{done} of {items.length}</span>
            )}
            {canAdd && <Button variant="ghost" size="xs" onClick={() => setTitle('')}><Plus />Add</Button>}
          </>
        }
      >
        {label}
      </SectionTitle>
      <div className="overflow-hidden rounded-xl border border-line">
        {items.length === 0 && title === null && <div className="px-4 py-5 text-center text-[13px] text-fg-3">No {label.toLowerCase()} yet.</div>}
        {items.map((c) => {
          const finished = c.statusCategory === 'DONE' || c.statusCategory === 'CANCELED'
          return (
            <button key={c.id} onClick={() => go(c.key)} className="flex h-11 w-full items-center gap-3 border-b border-line px-3.5 text-left text-[13px] transition-colors last:border-0 hover:bg-subtle/60">
              <StatusIcon category={c.statusCategory} color={c.statusColor} />
              <span className="w-16 shrink-0 font-mono text-[11px] text-fg-3">{c.key}</span>
              <span className={cn('min-w-0 flex-1 truncate', finished && 'text-fg-3 line-through decoration-fg-3/50')}>{c.title}</span>
              <IssueTypeIcon type={c.type} size={14} />
              <Avatar member={c.assignee} size="sm" />
            </button>
          )
        })}
        {title !== null && (
          <div className="flex h-11 items-center gap-3 px-3.5">
            {create.isPending ? <Spinner className="size-3.5 text-fg-3" /> : <Plus className="size-3.5 text-fg-3" />}
            <input
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') { e.preventDefault(); add() }
                if (e.key === 'Escape') { e.stopPropagation(); setTitle(null) }
              }}
              onBlur={() => !title.trim() && setTitle(null)}
              placeholder={isEpic ? 'Issue title, then Enter' : 'Subtask title, then Enter'}
              aria-label={isEpic ? 'New issue in this epic' : 'New subtask'}
              className="min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-fg-3"
            />
          </div>
        )}
      </div>
    </section>
  )
}


/* ------------------------------ Dependencies ------------------------------ */

function DependencyList({ title, items, empty, go, onRemove, canEdit }: {
  title: string; items: DependencyRef[]; empty: string; go: (key: string) => void; onRemove: (d: DependencyRef) => void; canEdit: boolean
}) {
  return (
    <div>
      <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-fg-3">{title}</p>
      <div className="overflow-hidden rounded-xl border border-line">
        {items.length === 0 && <div className="px-3.5 py-3 text-[13px] text-fg-3">{empty}</div>}
        {items.map((d) => {
          const finished = d.statusCategory === 'DONE' || d.statusCategory === 'CANCELED'
          return (
            <div key={d.dependencyId} className="group flex h-10 items-center gap-3 border-b border-line px-3.5 text-[13px] last:border-0 hover:bg-subtle/60">
              <button onClick={() => go(d.key)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                <StatusIcon category={d.statusCategory} color={d.statusColor} />
                <span className="w-16 shrink-0 font-mono text-[11px] text-fg-3">{d.key}</span>
                <span className={cn('min-w-0 flex-1 truncate', finished && 'text-fg-3 line-through decoration-fg-3/50')}>{d.title}</span>
              </button>
              {canEdit && (
                <Tooltip content="Remove link">
                  <Button variant="ghost" size="icon-xs" aria-label={`Remove link to ${d.key}`} className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100" onClick={() => onRemove(d)}><X /></Button>
                </Tooltip>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

/** "Blocked by" and "Blocks": links to other issues of the workspace; loops are refused by the API. */
function DependenciesSection({ issue, go, canEdit }: { issue: IssueDetail; go: (key: string) => void; canEdit: boolean }) {
  const { workspace } = useShell()
  const { data } = useDependencies(issue.id)
  const actions = useDependencyActions(issue.id)
  const candidates = useIssues(canEdit ? workspace?.id : undefined, { projectId: [issue.projectId], subtasks: 'false' })
  if (issue.type.level === 'SUBTASK') return null

  const blockedBy = data?.blockedBy ?? []
  const blocks = data?.blocks ?? []
  const linked = new Set([issue.id, ...blockedBy.map((d) => d.id), ...blocks.map((d) => d.id)])
  const items = (candidates.data?.pages.flatMap((p) => p.items) ?? [])
    .filter((i) => !linked.has(i.id))
    .map((i) => ({ value: i.id, label: i.title, hint: i.key, keywords: i.key, icon: <StatusIcon category={i.statusCategory} color={i.statusColor} /> }))
  const add = (input: { blockedBy: string } | { blocks: string }) =>
    actions.add.mutate(input, { onError: (e) => toast.error(errorText(e)) })
  const remove = (d: DependencyRef) =>
    actions.remove.mutate(d.dependencyId, { onSuccess: () => toast.success(`Link to ${d.key} removed`), onError: (e) => toast.error(errorText(e)) })
  const open = blockedBy.filter((d) => d.statusCategory !== 'DONE' && d.statusCategory !== 'CANCELED').length

  return (
    <section className="mt-8">
      <SectionTitle
        icon={<Ban />}
        aside={canEdit && (
          <>
            <Picker value={null} onChange={(v) => add({ blockedBy: v })} items={items} placeholder="Blocked by…" emptyText="No issues to link" align="end" width={320}>
              <Button variant="ghost" size="xs"><Plus />Blocked by</Button>
            </Picker>
            <Picker value={null} onChange={(v) => add({ blocks: v })} items={items} placeholder="Blocks…" emptyText="No issues to link" align="end" width={320}>
              <Button variant="ghost" size="xs"><Plus />Blocks</Button>
            </Picker>
          </>
        )}
      >
        Dependencies
        {open > 0 && <span className="ml-2 text-xs font-normal text-warning">Blocked by {open} open issue{open === 1 ? '' : 's'}</span>}
      </SectionTitle>
      <div className="grid gap-4">
        <DependencyList title="Blocked by" items={blockedBy} empty="Nothing blocks this issue." go={go} onRemove={remove} canEdit={canEdit} />
        <DependencyList title="Blocks" items={blocks} empty="This issue blocks nothing." go={go} onRemove={remove} canEdit={canEdit} />
      </div>
    </section>
  )
}

/* ------------------------------ Activity ------------------------------ */

const FIELD_NAMES: Record<string, string> = {
  title: 'title', description: 'description', priorityId: 'priority', typeId: 'type', estimate: 'estimate',
  startDate: 'start date', dueDate: 'due date', labels: 'labels', parentId: 'parent', epicId: 'epic',
}

/** Turns an activity row into a sentence; ids are resolved through the workspace config. */
function describe(a: ActivityRow, config: WorkspaceConfig, sprints: SprintRow[]): ReactNode {
  const b = (v: ReactNode) => <span className="font-medium text-fg">{v}</span>
  const status = (id: string | null) => config.workflows.flatMap((w) => w.statuses).find((s) => s.id === id)?.name ?? 'a removed status'
  const member = (id: string | null) => config.members.find((m) => m.id === id)?.name ?? 'a former member'
  switch (a.action) {
    case 'CREATED': return 'created the issue'
    case 'STATUS_CHANGED': return <>changed status from {b(status(a.fromValue))} to {b(status(a.toValue))}</>
    case 'ASSIGNED': return a.toValue ? <>assigned it to {b(member(a.toValue))}</> : 'removed the assignee'
    case 'MOVED_TO_SPRINT': return a.toValue ? <>moved it to {b(sprints.find((s) => s.id === a.toValue)?.name ?? 'a sprint')}</> : 'moved it to the backlog'
  }
  if (a.field === 'blockedBy') return a.toValue ? <>marked it blocked by {b(a.toValue)}</> : <>removed the block by {b(a.fromValue)}</>
  if (a.field === 'blocks') return a.toValue ? <>marked it as blocking {b(a.toValue)}</> : <>removed the block on {b(a.fromValue)}</>
  const field = FIELD_NAMES[a.field ?? ''] ?? a.field ?? 'a field'
  if (!a.toValue) return a.field === 'description' ? 'updated the description' : <>cleared the {field}</>
  switch (a.field) {
    case 'title': return <>renamed it to {b(`“${a.toValue}”`)}</>
    case 'priorityId': return <>set priority to {b(config.priorities.find((p) => p.id === a.toValue)?.name ?? '—')}</>
    case 'typeId': return <>changed the type to {b(config.issueTypes.find((t) => t.id === a.toValue)?.name ?? '—')}</>
    case 'estimate': return <>set the estimate to {b(`${a.toValue} pts`)}</>
    case 'startDate':
    case 'dueDate': return <>set the {field} to {b(formatDate(a.toValue))}</>
    case 'labels': return <>set labels to {b(a.toValue)}</>
    default: return <>changed the {field}</>
  }
}

function CommentItem({ comment, canEdit, canDelete, workspaceId, taskId, people }: {
  comment: Comment; canEdit: boolean; canDelete: boolean; workspaceId: string; taskId: string; people: MentionPerson[]
}) {
  const { edit, remove } = useCommentActions(workspaceId, taskId)
  const [draft, setDraft] = useState<string | null>(null)
  const editor = useRef<MentionTextareaHandle>(null)
  const editable = toEditable(comment.body)
  const commit = () => {
    const body = draft?.trim() && toStored(draft.trim(), editor.current?.picked ?? editable.picked)
    if (body && body !== comment.body) edit.mutate({ id: comment.id, body }, { onError: (e) => toast.error(errorText(e)) })
    setDraft(null)
  }
  return (
    <li className="relative flex gap-3">
      <Avatar member={comment.author} size="lg" className="size-[27px] ring-4 ring-surface" />
      <div className="group min-w-0 flex-1 rounded-xl border border-line bg-surface px-3.5 py-2.5 shadow-app-xs">
        <div className="flex items-center gap-1 text-xs">
          <span className="font-semibold text-fg">{comment.author.name}</span>
          <span className="text-fg-3">· {timeAgo(comment.createdAt)}{comment.editedAt && ' · edited'}</span>
          {(canEdit || canDelete) && draft === null && (
            <span className="ml-auto flex opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
              {canEdit && <Button variant="ghost" size="icon-xs" aria-label="Edit comment" onClick={() => setDraft(editable.text)}><Pencil /></Button>}
              {canDelete && <Button variant="ghost" size="icon-xs" aria-label="Delete comment"
                onClick={() => window.confirm('Delete this comment?') && remove.mutate(comment.id, { onError: (e) => toast.error(errorText(e)) })}>
                <Trash2 />
              </Button>}
            </span>
          )}
        </div>
        {draft === null ? (
          <CommentText body={comment.body} className="mt-1 whitespace-pre-wrap text-[13.5px] leading-relaxed text-fg-2" />
        ) : (
          <div className="mt-1">
            <MentionTextarea ref={editor} people={people} initialPicked={editable.picked} autoFocus rows={3} value={draft} onValueChange={setDraft} aria-label="Edit comment"
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') commit()
                if (e.key === 'Escape') { e.stopPropagation(); setDraft(null) }
              }}
              className="block w-full resize-y rounded-md bg-subtle/60 px-2 py-1.5 text-[13.5px] text-fg outline-none" />
            <div className="mt-1.5 flex justify-end gap-1.5">
              <Button size="xs" variant="ghost" onClick={() => setDraft(null)}>Cancel</Button>
              <Button size="xs" variant="primary" disabled={!draft.trim()} onClick={commit}>Save</Button>
            </div>
          </div>
        )}
      </div>
    </li>
  )
}

function ActivitySection({ issue, config, sprints, access }: { issue: IssueDetail; config: WorkspaceConfig; sprints: SprintRow[]; access: Access }) {
  const { user } = useAuth()
  const { workspace } = useShell()
  const comments = useComments(issue.id)
  const activity = useActivity(issue.id)
  const { add } = useCommentActions(workspace?.id, issue.id)
  const [body, setBody] = useState('')

  // Comments render as cards; their COMMENTED rows would only repeat them.
  type Entry = { at: string; comment?: Comment; row?: ActivityRow }
  const entries: Entry[] = [
    ...(comments.data ?? []).map((c) => ({ at: c.createdAt, comment: c })),
    ...(activity.data ?? []).filter((a) => a.action !== 'COMMENTED').map((a) => ({ at: a.createdAt, row: a })),
  ].sort((x, y) => x.at.localeCompare(y.at))

  const composer = useRef<MentionTextareaHandle>(null)
  const people: MentionPerson[] = config.members.map((m) => ({ id: m.id, name: m.name, avatarColor: m.avatarColor, email: m.email }))
  const post = () => {
    const text = body.trim()
    if (!text) return
    add.mutate(toStored(text, composer.current?.picked ?? new Map()), { onSuccess: () => setBody(''), onError: (e) => toast.error(errorText(e)) })
  }
  const count = comments.data?.length ?? issue.commentCount

  return (
    <section className="mt-8">
      <SectionTitle icon={<MessageSquare />} aside={<span className="text-xs text-fg-3">{count} {count === 1 ? 'comment' : 'comments'}</span>}>Activity</SectionTitle>
      {comments.isLoading || activity.isLoading ? (
        <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-8" />)}</div>
      ) : (
        <ol className="relative space-y-5 before:absolute before:bottom-3 before:left-[13px] before:top-3 before:w-px before:bg-line">
          {entries.map((e) =>
            e.comment ? (
              <CommentItem key={e.comment.id} comment={e.comment} workspaceId={workspace!.id} taskId={issue.id}
                canEdit={e.comment.author.id === user?.id && access.comment}
                canDelete={(e.comment.author.id === user?.id && access.comment) || access.moderate} people={people} />
            ) : (
              <li key={e.row!.id} className="relative flex items-center gap-3 text-[13px] text-fg-2">
                <span className="flex size-[27px] shrink-0 items-center justify-center">
                  <Avatar member={e.row!.actor} size="sm" className="ring-4 ring-surface" />
                </span>
                <span className="min-w-0">
                  <span className="font-medium text-fg">{e.row!.actor.name}</span> {describe(e.row!, config, sprints)}{' '}
                  <span className="text-fg-3">· {timeAgo(e.at)}</span>
                </span>
              </li>
            ),
          )}
          {!access.comment ? (
            <li className="relative pl-10 text-[12.5px] text-fg-3">Your role can't comment in this project.</li>
          ) : (
          <li className="relative flex gap-3">
            {user && <Avatar member={user} size="lg" className="size-[27px] ring-4 ring-surface" />}
            <div className="min-w-0 flex-1 rounded-xl border border-line bg-surface shadow-app-xs transition-[border-color,box-shadow] focus-within:border-primary focus-within:ring-3 focus-within:ring-primary/15">
              <MentionTextarea
                ref={composer}
                people={people}
                placement="above"
                value={body}
                onValueChange={setBody}
                onKeyDown={(e) => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') post() }}
                rows={2}
                maxLength={10_000}
                placeholder="Leave a comment… Type @ to mention someone"
                aria-label="New comment"
                className="block w-full resize-none bg-transparent px-3.5 pt-2.5 text-[13.5px] text-fg outline-none placeholder:text-fg-3"
              />
              <div className="flex items-center justify-end gap-2 px-2.5 pb-2">
                <span className="text-[11px] text-fg-3">Ctrl + Enter</span>
                <Button size="xs" variant="primary" disabled={!body.trim() || add.isPending} onClick={post}>Comment</Button>
              </div>
            </div>
          </li>
          )}
        </ol>
      )}
    </section>
  )
}

/* --------------------------------- Body ---------------------------------- */

export function IssueBody({ issueKey, mode, onClose }: { issueKey: string; mode: BodyMode; onClose?: () => void }) {
  const navigate = useNavigate()
  const { workspace, projects, openIssue, can } = useShell()
  const { data: config } = useWorkspaceConfig(workspace?.id)
  const { data: issue, isLoading, error } = useIssue(workspace?.id, issueKey)
  const update = useUpdateIssue(workspace?.id)
  const remove = useDeleteIssue(workspace?.id)
  const project = projects.find((p) => p.id === issue?.projectId)
  const { data: sprints = [] } = useSprints(issue?.projectId)
  const epicTypeIds = config?.issueTypes.filter((t) => t.level === 'EPIC').map((t) => t.id) ?? []
  const epicQuery = useIssues(issue?.type.level === 'STANDARD' && epicTypeIds.length ? workspace?.id : undefined, { projectId: issue ? [issue.projectId] : [], typeId: epicTypeIds })
  const epics = epicQuery.data?.pages.flatMap((p) => p.items) ?? []

  const overlay = mode === 'drawer' || mode === 'modal'
  const wide = mode === 'modal' || mode === 'page'

  const closeBar = (
    <div className="flex h-12 shrink-0 items-center justify-end border-b border-line px-4">
      {overlay && <D.Title className="sr-only">Issue {issueKey}</D.Title>}
      {onClose && <Button variant="ghost" size="icon-xs" aria-label="Close" onClick={onClose}><X /></Button>}
    </div>
  )
  if (isLoading || !config) {
    return <div className="flex h-full flex-col">{closeBar}<div className="space-y-3 p-6"><Skeleton className="h-6 w-40" /><Skeleton className="h-8 w-3/4" /><Skeleton className="h-24" /></div></div>
  }
  if (!issue) {
    return (
      <div className="flex h-full flex-col">
        {closeBar}
        <EmptyState className="my-auto" icon={<SearchX />} title="Issue not found"
          description={error instanceof ApiError && error.status !== 404 ? error.message : `There is no issue ${issueKey.toUpperCase()} in this workspace.`} />
      </div>
    )
  }

  const save = (patch: UpdateIssueInput) => update.mutate({ id: issue.id, ...patch }, { onError: (e) => toast.error(errorText(e)) })
  // Links inside the full page navigate between pages; elsewhere they swap the panel content.
  const go = (key: string) => (mode === 'page' ? navigate(`/issues/${key}`) : openIssue(key))
  const fields: FieldProps = { issue, config, save }
  const access: Access = {
    edit: can('issue.edit', issue.projectId),
    create: can('issue.create', issue.projectId),
    comment: can('comment.create', issue.projectId),
    remove: can('issue.delete', issue.projectId),
    moderate: can('member.manage'),
  }
  const finished = issue.statusCategory === 'DONE' || issue.statusCategory === 'CANCELED'

  const deleteIssue = () => {
    const extra = issue.subtaskCount ? ` and its ${issue.subtaskCount} subtask${issue.subtaskCount === 1 ? '' : 's'}` : ''
    if (!window.confirm(`Delete ${issue.key}${extra}? This cannot be undone.`)) return
    remove.mutate(issue.id, {
      onSuccess: () => {
        toast.success(`${issue.key} deleted`)
        if (mode === 'page') navigate('/issues')
        else onClose?.()
      },
      onError: (e) => toast.error(errorText(e)),
    })
  }

  // A disabled fieldset turns every property picker and date input read-only at once.
  const properties = (
    <fieldset disabled={!access.edit} className="contents"><div className="space-y-5">
      <Group title="Properties">
        <Row icon={<CircleDot />} label="Status"><StatusField {...fields} workflowId={project?.workflowId} /></Row>
        <Row icon={<Hash />} label="Priority"><PriorityField {...fields} /></Row>
        <Row icon={<User />} label="Assignee"><AssigneeField {...fields} /></Row>
        <Row icon={<User />} label="Reporter"><span className="flex items-center gap-1.5 px-1.5"><Avatar member={issue.createdBy} size="sm" />{issue.createdBy.name}</span></Row>
      </Group>
      <Group title="Planning">
        <Row icon={<Timer />} label="Sprint"><SprintField {...fields} sprints={sprints} /></Row>
        <Row icon={<Hash />} label="Estimate"><EstimateField {...fields} /></Row>
        {issue.type.level === 'STANDARD' && <Row icon={<Layers />} label="Epic"><EpicField {...fields} epics={epics} go={go} /></Row>}
        {issue.parent && (
          <Row icon={<Link2 />} label="Parent">
            <button onClick={() => go(issue.parent!.key)} className="flex max-w-full items-center gap-1.5 rounded-md px-1.5 py-1 hover:bg-subtle">
              <span className="font-mono text-[11px] text-fg-3">{issue.parent.key}</span><span className="truncate">{issue.parent.title}</span>
            </button>
          </Row>
        )}
        <Row icon={<Tag />} label="Labels"><LabelsField {...fields} /></Row>
      </Group>
      <Group title="Dates">
        <Row icon={<CalendarDays />} label="Start"><DateField label="Start date" value={issue.startDate} onChange={(v) => save({ startDate: v })} /></Row>
        <Row icon={<CalendarDays />} label="Due"><DateField label="Due date" value={issue.dueDate} onChange={(v) => save({ dueDate: v })} /></Row>
        <Row icon={<Clock />} label="Created"><span className="px-1.5 text-fg-2">{timeAgo(issue.createdAt)}</span></Row>
        <Row icon={<Clock />} label="Updated"><span className="px-1.5 text-fg-2">{timeAgo(issue.updatedAt)}</span></Row>
      </Group>
    </div></fieldset>
  )

  // Narrow layouts (drawer, split): a compact two-column summary instead of the side column.
  const compact = (
    <fieldset disabled={!access.edit} className="contents"><div className="grid grid-cols-2 gap-x-4 gap-y-3">
      <Cell label="Assignee"><AssigneeField {...fields} /></Cell>
      <Cell label="Priority"><PriorityField {...fields} /></Cell>
      <Cell label="Sprint"><SprintField {...fields} sprints={sprints} /></Cell>
      <Cell label="Estimate"><EstimateField {...fields} /></Cell>
      {issue.type.level === 'STANDARD' && <Cell label="Epic"><EpicField {...fields} epics={epics} go={go} /></Cell>}
      <Cell label="Due"><DateField label="Due date" value={issue.dueDate} onChange={(v) => save({ dueDate: v })} /></Cell>
      <div className="col-span-2"><Cell label="Labels"><LabelsField {...fields} /></Cell></div>
    </div></fieldset>
  )

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Top bar: breadcrumb + actions */}
      <div className="flex h-12 shrink-0 items-center gap-1.5 border-b border-line px-4 text-[12.5px] text-fg-2">
        <span className="truncate font-medium text-fg-2">{project?.name}</span>
        {issue.epic && (<><ChevronRight className="size-3.5 shrink-0 text-fg-3" /><button onClick={() => go(issue.epic!.key)} className="min-w-0 truncate rounded px-1 hover:bg-subtle hover:text-fg">{issue.epic.title}</button></>)}
        {issue.parent && (<><ChevronRight className="size-3.5 shrink-0 text-fg-3" /><button onClick={() => go(issue.parent!.key)} className="rounded px-1 font-mono hover:bg-subtle hover:text-fg">{issue.parent.key}</button></>)}
        <ChevronRight className="size-3.5 shrink-0 text-fg-3" />
        <span className="font-mono text-fg">{issue.key}</span>
        {update.isPending && <Spinner className="ml-1 size-3.5 text-fg-3" />}
        <div className="ml-auto flex items-center gap-0.5">
          <Tooltip content="Copy link">
            <Button variant="ghost" size="icon-xs" aria-label="Copy link"
              onClick={() => { navigator.clipboard?.writeText(`${location.origin}/issues/${issue.key}`); toast.success('Link copied') }}>
              <Link2 />
            </Button>
          </Tooltip>
          {mode !== 'page' && (
            <Tooltip content="Open full page">
              <Button variant="ghost" size="icon-xs" aria-label="Open full page" onClick={() => navigate(`/issues/${issue.key}`)}><Maximize2 /></Button>
            </Tooltip>
          )}
          {access.remove && (
            <Menu>
              <MenuTrigger asChild><Button variant="ghost" size="icon-xs" aria-label="More actions"><MoreHorizontal /></Button></MenuTrigger>
              <MenuContent align="end" className="w-44">
                <MenuItem danger onSelect={deleteIssue}><Trash2 />Delete issue</MenuItem>
              </MenuContent>
            </Menu>
          )}
          {onClose && <Button variant="ghost" size="icon-xs" aria-label="Close" onClick={onClose}><X /></Button>}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className={cn(wide && 'grid lg:grid-cols-[minmax(0,1fr)_320px]')}>
          <div className={cn('min-w-0 px-6 py-6', wide && 'lg:px-10 lg:py-8')}>
            <fieldset disabled={!access.edit} className="flex flex-wrap items-center gap-2">
              <TypeField {...fields} />
              <StatusField {...fields} workflowId={project?.workflowId} pill />
              {!wide && <PriorityField {...fields} />}
            </fieldset>
            <TitleEditor key={issue.id} issue={issue} save={save} wide={wide} overlay={overlay} readOnly={!access.edit} />
            <p className={cn('mt-2 text-[12.5px] text-fg-3', finished && 'text-success')}>
              Opened {timeAgo(issue.createdAt)} by <span className="text-fg-2">{issue.createdBy.name}</span>
              {issue.assignee && <> · assigned to <span className="text-fg-2">{issue.assignee.name}</span></>}
            </p>

            {!wide && <div className="mt-5 rounded-xl border border-line bg-canvas/40 p-3">{compact}</div>}

            <DescriptionEditor key={`d-${issue.id}`} issue={issue} save={save} readOnly={!access.edit} />
            <ChildrenSection key={`c-${issue.id}`} issue={issue} config={config} go={go} canCreate={access.create} />
            <DependenciesSection issue={issue} go={go} canEdit={access.edit} />
            <ActivitySection issue={issue} config={config} sprints={sprints} access={access} />
          </div>

          {wide && (
            <aside className="border-t border-line bg-canvas/40 px-6 py-6 lg:border-l lg:border-t-0 lg:py-8">
              <div className="lg:sticky lg:top-6">{properties}</div>
            </aside>
          )}
        </div>
      </div>
    </div>
  )
}
