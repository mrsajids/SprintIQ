import { useMemo, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useParams } from 'react-router-dom'
import { toast } from 'sonner'
import {
  DndContext, DragOverlay, KeyboardSensor, MouseSensor, TouchSensor, closestCorners, useDroppable, useSensor, useSensors,
  type DragEndEvent, type DragOverEvent, type DragStartEvent,
} from '@dnd-kit/core'
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { ChevronDown, GripVertical, MoreHorizontal, Pencil, Play, Plus, SearchX, Trash2, Flag } from 'lucide-react'
import { ApiError } from '@/api'
import { cn } from '@/lib/utils'
import { useAllIssues, useMoveIssue, useSprints, type Issue, type Sprint } from '@/features/issues'
import {
  Avatar, Badge, Button, Card, EmptyState, IssueTypeIcon, Menu, MenuContent, MenuItem, MenuTrigger, PriorityIcon, Skeleton, StatusIcon, Switch,
} from '@/design/ui'
import { useShell } from '@/shell/shell-context'
import { LabelChip, Page, formatDate } from '../common'
import { SprintDialogs, useDeleteSprint, type SprintDialogState } from '../sprints/SprintDialogs'

const BACKLOG = 'backlog'
type Sections = Record<string, string[]>
const finished = (i: Issue) => i.statusCategory === 'DONE' || i.statusCategory === 'CANCELED'

/* --------------------------------- Rows --------------------------------- */

function RowContent({ issue, handle }: { issue: Issue; handle?: ReactNode }) {
  return (
    <>
      {handle ?? <GripVertical className="size-3.5 shrink-0 text-fg-3" />}
      <PriorityIcon priority={issue.priority} />
      <span className="w-[68px] shrink-0 font-mono text-[11.5px] text-fg-3">{issue.key}</span>
      <StatusIcon category={issue.statusCategory} color={issue.statusColor} />
      <IssueTypeIcon type={issue.type} size={14} />
      <span className={cn('min-w-0 flex-1 truncate text-fg', finished(issue) && 'text-fg-2 line-through decoration-fg-3/50')}>{issue.title}</span>
      {issue.epic && <span className="hidden max-w-40 truncate rounded-[5px] bg-[color-mix(in_oklab,var(--type-epic)_12%,transparent)] px-1.5 text-[11px] font-medium text-type-epic md:inline">{issue.epic.title}</span>}
      <span className="hidden items-center gap-1 lg:flex">{issue.labels.slice(0, 2).map((l) => <LabelChip key={l.id} label={l} />)}</span>
      <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-subtle px-1.5 text-[11px] font-medium text-fg-2 tabular">{issue.estimate ?? '–'}</span>
      <Avatar member={issue.assignee} size="md" />
    </>
  )
}

const ROW = 'flex h-10 items-center gap-3 border-b border-line bg-surface px-3 text-[13px] last:border-b-0'

function SortableRow({ issue, onOpen }: { issue: Issue; onOpen: (issue: Issue) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: issue.id })
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' && !isDragging) return onOpen(issue)
    listeners?.onKeyDown?.(e)
  }
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      {...attributes}
      {...listeners}
      onKeyDown={onKeyDown}
      onClick={() => onOpen(issue)}
      aria-roledescription="Draggable issue"
      aria-label={`${issue.key} ${issue.title}. Space to move, Enter to open.`}
      className={cn(ROW, 'cursor-grab touch-manipulation outline-none transition-colors hover:bg-subtle/70 focus-visible:bg-primary-soft', isDragging && 'opacity-40')}
    >
      <RowContent issue={issue} />
    </div>
  )
}

/* -------------------------------- Section -------------------------------- */

function Section({ id, title, meta, badge, actions, ids, byId, onOpen, onAdd, highlight, footer }: {
  id: string
  title: string
  meta: string
  badge?: ReactNode
  actions?: ReactNode
  ids: string[]
  byId: Map<string, Issue>
  onOpen: (issue: Issue) => void
  /** Absent when the user can't create issues here. */
  onAdd?: () => void
  highlight: boolean
  footer?: ReactNode
}) {
  const { setNodeRef } = useDroppable({ id })
  const [open, setOpen] = useState(true)
  const items = ids.map((x) => byId.get(x)).filter((i): i is Issue => !!i)
  return (
    <section ref={setNodeRef} aria-label={title}>
    <Card className={cn('overflow-hidden transition-shadow', highlight && 'ring-2 ring-primary/50')}>
      <div className="flex items-center gap-2 border-b border-line bg-subtle/50 px-3 py-2">
        <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex min-w-0 items-center gap-2 text-left">
          <ChevronDown className={cn('size-3.5 shrink-0 text-fg-3 transition-transform', !open && '-rotate-90')} />
          <span className="truncate text-[13px] font-semibold">{title}</span>
        </button>
        {badge}
        <span className="truncate text-xs text-fg-3">{meta}</span>
        <div className="ml-auto flex shrink-0 items-center gap-1">{actions}</div>
      </div>
      {open && (
        <SortableContext items={ids} strategy={verticalListSortingStrategy}>
          <div className="min-h-10">
            {items.map((i) => <SortableRow key={i.id} issue={i} onOpen={onOpen} />)}
            {!items.length && <div className="flex h-12 items-center justify-center text-xs text-fg-3">Drag issues here</div>}
          </div>
        </SortableContext>
      )}
      <div className="flex items-center border-t border-line px-1.5 py-1">
        {onAdd && <Button variant="ghost" size="xs" className="text-fg-3" onClick={onAdd}><Plus />Add issue</Button>}
        {footer}
      </div>
    </Card>
    </section>
  )
}

/* ---------------------------------- Page --------------------------------- */

export function BacklogPage() {
  const { key } = useParams()
  const { workspace, projects, openIssue, openNewIssue, can } = useShell()
  const project = projects.find((p) => p.key === key)
  const kanban = project?.method === 'KANBAN'
  const sprints = useSprints(project?.id)
  const issues = useAllIssues(workspace?.id, { projectId: project ? [project.id] : [], subtasks: 'false' }, !!project)
  const move = useMoveIssue(workspace?.id)
  const deleteSprint = useDeleteSprint(project)

  const [dialog, setDialog] = useState<SprintDialogState>(null)
  const [showFinished, setShowFinished] = useState(false)
  const [override, setOverride] = useState<Sections | null>(null)
  const [dragId, setDragId] = useState<string | null>(null)
  const [overSection, setOverSection] = useState<string | null>(null)

  const open = useMemo(() => (kanban ? [] : (sprints.data ?? []).filter((s) => s.status !== 'COMPLETED')), [sprints.data, kanban])
  const work = useMemo(() => (issues.data ?? []).filter((i) => i.type.level !== 'EPIC'), [issues.data])
  const byId = useMemo(() => new Map(work.map((i) => [i.id, i])), [work])
  const hiddenDone = work.filter((i) => !i.sprintId && finished(i)).length
  const base = useMemo<Sections>(() => {
    const sections: Sections = Object.fromEntries(open.map((s) => [s.id, work.filter((i) => i.sprintId === s.id).map((i) => i.id)]))
    // Kanban has no sprints: every top-level issue is in one list.
    sections[BACKLOG] = work.filter((i) => (kanban || !i.sprintId) && (showFinished || !finished(i))).map((i) => i.id)
    return sections
  }, [open, work, kanban, showFinished])
  const sections = override ?? base
  const sectionOf = (id: string) => (id in sections ? id : Object.keys(sections).find((s) => sections[s].includes(id)))

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates, keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space', 'Enter'] } }),
  )

  const onDragStart = ({ active }: DragStartEvent) => {
    setDragId(String(active.id))
    setOverride(structuredClone(base))
  }
  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (!over) return
    const from = sectionOf(String(active.id))
    const to = sectionOf(String(over.id))
    setOverSection(to ?? null)
    if (!from || !to || from === to) return
    setOverride((prev) => {
      const s = prev ?? base
      const at = over.id === to ? s[to].length : Math.max(0, s[to].indexOf(String(over.id)))
      return { ...s, [from]: s[from].filter((x) => x !== active.id), [to]: [...s[to].slice(0, at), String(active.id), ...s[to].slice(at)] }
    })
  }
  const reset = () => { setDragId(null); setOverSection(null) }

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    reset()
    const id = String(active.id)
    const issue = byId.get(id)
    const to = over ? sectionOf(String(over.id)) : undefined
    if (!issue || !to || !override) return setOverride(null)

    let list = override[to]
    const overIndex = list.indexOf(String(over!.id))
    if (overIndex !== -1 && overIndex !== list.indexOf(id)) list = arrayMove(list, list.indexOf(id), overIndex)
    const index = list.indexOf(id)
    const beforeId = list[index - 1] ?? null
    const afterId = list[index + 1] ?? null
    const fromSection = kanban || !issue.sprintId ? BACKLOG : issue.sprintId
    const sprintChanged = !kanban && to !== fromSection
    const original = base[fromSection] ?? []
    const at = original.indexOf(id)
    if (!sprintChanged && original[at - 1] === (beforeId ?? undefined) && original[at + 1] === (afterId ?? undefined)) return setOverride(null)

    setOverride({ ...override, [to]: list })
    const target = to === BACKLOG ? 'the backlog' : open.find((s) => s.id === to)?.name
    move.mutate(
      { id, ...(sprintChanged && { sprintId: to === BACKLOG ? null : to }), beforeId, afterId },
      {
        onSuccess: () => sprintChanged && toast.success(`${issue.key} → ${target}`),
        onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Could not move the issue'),
        onSettled: () => setOverride(null),
      },
    )
  }

  if (!project) return <EmptyState className="h-full" icon={<SearchX />} title="Project not found" description={`No project with key “${key}” in this workspace.`} />

  const stats = (ids: string[]) => {
    const list = ids.map((x) => byId.get(x)).filter((i): i is Issue => !!i)
    return `${list.length} issue${list.length === 1 ? '' : 's'} · ${list.reduce((sum, i) => sum + (i.estimate ?? 0), 0)} pts`
  }
  const active = open.find((s) => s.status === 'ACTIVE')
  const dragging = dragId ? byId.get(dragId) : undefined
  const canCreate = can('issue.create', project.id)
  const canPlan = can('sprint.manage', project.id)
  const sprintActions = (s: Sprint) => canPlan && (
    <>
      {s.status === 'ACTIVE' ? (
        <Button size="xs" onClick={() => setDialog({ kind: 'complete', sprint: s })}><Flag />Complete</Button>
      ) : (
        <Button size="xs" variant={active ? 'secondary' : 'primary'} disabled={!!active} title={active ? `${active.name} is active` : undefined}
          onClick={() => setDialog({ kind: 'start', sprint: s })}><Play />Start</Button>
      )}
      <Menu>
        <MenuTrigger asChild><Button variant="ghost" size="icon-xs" aria-label={`${s.name} actions`}><MoreHorizontal /></Button></MenuTrigger>
        <MenuContent align="end" className="w-44">
          <MenuItem onSelect={() => setDialog({ kind: 'edit', sprint: s })}><Pencil />Edit sprint</MenuItem>
          {s.status === 'PLANNED' && <MenuItem danger onSelect={() => deleteSprint(s)}><Trash2 />Delete sprint</MenuItem>}
        </MenuContent>
      </Menu>
    </>
  )

  return (
    <Page
      title="Backlog"
      description={kanban ? `${project.name} · Kanban: drag to set priority order` : `${project.name} · plan upcoming work by dragging issues into a sprint`}
      actions={!kanban && canPlan && <Button variant="primary" onClick={() => setDialog({ kind: 'create' })}><Plus />Create sprint</Button>}
    >
      {issues.isLoading || sprints.isLoading ? (
        <div className="space-y-4">{[0, 1].map((i) => <Skeleton key={i} className="h-40 rounded-xl" />)}</div>
      ) : (
        <DndContext sensors={can('issue.edit', project.id) ? sensors : []} collisionDetection={closestCorners} onDragStart={onDragStart} onDragOver={onDragOver} onDragEnd={onDragEnd}
          onDragCancel={() => { reset(); setOverride(null) }}>
          <div className="space-y-4">
            {open.map((s) => (
              <Section
                key={s.id}
                id={s.id}
                title={s.name}
                badge={<Badge tone={s.status === 'ACTIVE' ? 'success' : 'neutral'}>{s.status === 'ACTIVE' ? 'Active' : 'Planned'}</Badge>}
                meta={`${formatDate(s.startDate)} – ${formatDate(s.endDate)} · ${stats(sections[s.id] ?? [])}`}
                actions={sprintActions(s)}
                ids={sections[s.id] ?? []}
                byId={byId}
                onOpen={(i) => openIssue(i.key)}
                onAdd={canCreate ? () => openNewIssue({ projectId: project.id, sprintId: s.id }) : undefined}
                highlight={!!dragging && overSection === s.id && dragging.sprintId !== s.id}
              />
            ))}
            <Section
              id={BACKLOG}
              title="Backlog"
              meta={stats(sections[BACKLOG] ?? [])}
              ids={sections[BACKLOG] ?? []}
              byId={byId}
              onOpen={(i) => openIssue(i.key)}
              onAdd={canCreate ? () => openNewIssue({ projectId: project.id }) : undefined}
              highlight={!!dragging && overSection === BACKLOG && !!dragging.sprintId}
              footer={hiddenDone > 0 && (
                <label className="ml-auto flex items-center gap-2 pr-2 text-xs text-fg-3">
                  <Switch checked={showFinished} onCheckedChange={setShowFinished} />Show {hiddenDone} finished
                </label>
              )}
            />
          </div>
          <DragOverlay dropAnimation={{ duration: 180, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }}>
            {dragging && <div className={cn(ROW, 'rounded-lg border border-line shadow-app-xl ring-1 ring-primary/30')}><RowContent issue={dragging} /></div>}
          </DragOverlay>
        </DndContext>
      )}
      <SprintDialogs state={dialog} onClose={() => setDialog(null)} project={project} sprints={sprints.data ?? []} />
    </Page>
  )
}
