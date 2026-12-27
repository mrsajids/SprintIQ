import { useMemo, useState, type KeyboardEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import {
  DndContext, DragOverlay, KeyboardSensor, MouseSensor, TouchSensor, closestCorners, useDroppable, useSensor, useSensors,
  type DragEndEvent, type DragOverEvent, type DragStartEvent,
} from '@dnd-kit/core'
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Columns3, Flag, IterationCw, Plus, Search, SearchX, UserRound } from 'lucide-react'
import { ApiError } from '@/api'
import { cn, daysUntil } from '@/lib/utils'
import { useAuth } from '@/features/auth'
import { useWorkspaceConfig, type WorkflowStatus } from '@/features/app-config'
import { useAllIssues, useMoveIssue, useSprints, type Issue, type IssueFilters } from '@/features/issues'
import { Avatar, Button, EmptyState, Input, Progress, Skeleton, StatusIcon, Tooltip } from '@/design/ui'
import { useShell } from '@/shell/shell-context'
import { Page, formatDate } from '../common'
import { BoardCard } from './BoardCard'
import { SprintDialogs, type SprintDialogState } from '../sprints/SprintDialogs'

type Columns = Record<string, string[]>
const HIDDEN_UNLESS_USED = ['BACKLOG', 'CANCELED']

/* --------------------------------- Pieces -------------------------------- */

function SortableCard({ issue, onOpen }: { issue: Issue; onOpen: (issue: Issue) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: issue.id })
  // Space picks a card up (keyboard drag); Enter opens it.
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' && !isDragging) return onOpen(issue)
    listeners?.onKeyDown?.(e)
  }
  return (
    <BoardCard
      ref={setNodeRef}
      issue={issue}
      dragging={isDragging}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      {...attributes}
      {...listeners}
      onKeyDown={onKeyDown}
      onClick={() => onOpen(issue)}
      aria-roledescription="Draggable issue"
      aria-label={`${issue.key} ${issue.title}. Space to move, Enter to open.`}
    />
  )
}

function Column({ status, ids, byId, onOpen, onAdd, highlight }: {
  status: WorkflowStatus
  ids: string[]
  byId: Map<string, Issue>
  onOpen: (issue: Issue) => void
  /** Absent when the user can't create issues here. */
  onAdd?: () => void
  highlight: boolean
}) {
  const { setNodeRef } = useDroppable({ id: status.id })
  const cards = ids.map((id) => byId.get(id)).filter((i): i is Issue => !!i)
  const points = cards.reduce((sum, i) => sum + (i.estimate ?? 0), 0)
  const overWip = status.wipLimit !== null && cards.length > status.wipLimit
  return (
    <section
      ref={setNodeRef}
      aria-label={`${status.name}, ${cards.length} issues`}
      className={cn(
        'flex w-[280px] shrink-0 flex-col rounded-xl bg-subtle/60 ring-1 ring-inset ring-line transition-[background-color,box-shadow] duration-200',
        highlight && 'bg-primary-soft ring-2 ring-primary/50',
        overWip && !highlight && 'ring-danger/40',
      )}
    >
      <header className="flex items-center gap-2 px-3 pb-2 pt-3">
        <StatusIcon category={status.category} color={status.color} />
        <span className="truncate text-[13px] font-semibold">{status.name}</span>
        <span className="rounded-full bg-surface px-1.5 text-[11px] font-medium text-fg-2 ring-1 ring-line tabular">{cards.length}</span>
        <span className="text-[11px] text-fg-3 tabular">{points} pts</span>
        <div className="ml-auto flex items-center gap-1">
          {status.wipLimit !== null && (
            <Tooltip content={overWip ? 'Over the work-in-progress limit' : 'Work-in-progress limit'}>
              <span className={cn('rounded-md px-1.5 text-[10.5px] font-medium tabular', overWip ? 'bg-danger-soft text-danger' : 'text-fg-3')}>
                {cards.length}/{status.wipLimit}
              </span>
            </Tooltip>
          )}
          {onAdd && (
            <Tooltip content="Add issue">
              <Button variant="ghost" size="icon-xs" aria-label={`Add issue to ${status.name}`} onClick={onAdd}><Plus /></Button>
            </Tooltip>
          )}
        </div>
      </header>
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <div className="flex min-h-[120px] flex-1 flex-col gap-2 px-2 pb-2">
          {cards.map((i) => <SortableCard key={i.id} issue={i} onOpen={onOpen} />)}
          {!cards.length && (
            <div className="flex flex-1 items-center justify-center rounded-[10px] border border-dashed border-line-strong/70 py-8 text-xs text-fg-3">
              Drop issues here
            </div>
          )}
        </div>
      </SortableContext>
    </section>
  )
}

/* ---------------------------------- Page --------------------------------- */

export function BoardPage() {
  const { key } = useParams()
  const { user } = useAuth()
  const { workspace, projects, openIssue, openNewIssue, can } = useShell()
  const project = projects.find((p) => p.key === key)
  const { data: config } = useWorkspaceConfig(workspace?.id)
  const sprints = useSprints(project?.id)
  const active = sprints.data?.find((s) => s.status === 'ACTIVE')
  const kanban = project?.method === 'KANBAN'

  // Scrum: the active sprint. Kanban: everything that has left the backlog and is not canceled.
  const filters: IssueFilters = kanban
    ? { projectId: project ? [project.id] : [], subtasks: 'false', statusCategory: ['TODO', 'IN_PROGRESS', 'REVIEW', 'DONE'] }
    : { projectId: project ? [project.id] : [], subtasks: 'false', sprintId: active?.id }
  const board = useAllIssues(workspace?.id, filters, !!project && (kanban || !!active))
  const move = useMoveIssue(workspace?.id)

  const [q, setQ] = useState('')
  const [assignees, setAssignees] = useState<string[]>([])
  const [override, setOverride] = useState<Columns | null>(null)
  const [dragId, setDragId] = useState<string | null>(null)
  const [overCol, setOverCol] = useState<string | null>(null)
  const [dialog, setDialog] = useState<SprintDialogState>(null)

  const all = useMemo(() => (board.data ?? []).filter((i) => i.type.level !== 'EPIC'), [board.data])
  const byId = useMemo(() => new Map(all.map((i) => [i.id, i])), [all])
  const visible = useMemo(() => {
    const text = q.trim().toLowerCase()
    return all.filter(
      (i) =>
        (!text || `${i.key} ${i.title}`.toLowerCase().includes(text)) &&
        (!assignees.length || assignees.includes(i.assignee?.id ?? 'none')),
    )
  }, [all, q, assignees])

  const workflow = config?.workflows.find((w) => w.id === project?.workflowId) ?? config?.workflows[0]
  const statuses = useMemo(
    () => (workflow?.statuses ?? []).filter((s) => !HIDDEN_UNLESS_USED.includes(s.category) || all.some((i) => i.statusId === s.id)),
    [workflow, all],
  )
  const base = useMemo<Columns>(
    () => Object.fromEntries(statuses.map((s) => [s.id, visible.filter((i) => i.statusId === s.id).map((i) => i.id)])),
    [statuses, visible],
  )
  const columns = override ?? base
  const containerOf = (id: string) => (id in columns ? id : Object.keys(columns).find((c) => columns[c].includes(id)))

  const sensors = useSensors(
    // Mouse: drag after 6px, so a click still opens the card. Touch: press and hold, so the board still scrolls.
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates, keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space', 'Enter'] } }),
  )

  const onDragStart = ({ active: a }: DragStartEvent) => {
    setDragId(String(a.id))
    setOverride(structuredClone(base))
  }

  // Crossing into another column moves the card there right away, so the drop position is visible.
  const onDragOver = ({ active: a, over }: DragOverEvent) => {
    if (!over) return
    const from = containerOf(String(a.id))
    const to = containerOf(String(over.id))
    setOverCol(to ?? null)
    if (!from || !to || from === to) return
    setOverride((prev) => {
      const cols = prev ?? base
      const target = cols[to]
      const at = over.id === to ? target.length : Math.max(0, target.indexOf(String(over.id)))
      return { ...cols, [from]: cols[from].filter((x) => x !== a.id), [to]: [...target.slice(0, at), String(a.id), ...target.slice(at)] }
    })
  }

  const reset = () => {
    setDragId(null)
    setOverCol(null)
  }

  const onDragEnd = ({ active: a, over }: DragEndEvent) => {
    reset()
    const id = String(a.id)
    const issue = byId.get(id)
    const to = over ? containerOf(String(over.id)) : undefined
    if (!issue || !to || !override) return setOverride(null)

    let list = override[to]
    const overIndex = list.indexOf(String(over!.id))
    const fromIndex = list.indexOf(id)
    if (overIndex !== -1 && overIndex !== fromIndex) list = arrayMove(list, fromIndex, overIndex)
    const next = { ...override, [to]: list }

    const index = list.indexOf(id)
    const beforeId = list[index - 1] ?? null
    const afterId = list[index + 1] ?? null
    const statusChanged = to !== issue.statusId
    const originalList = base[issue.statusId] ?? []
    const originalIndex = originalList.indexOf(id)
    const samePlace = !statusChanged && originalList[originalIndex - 1] === (beforeId ?? undefined) && originalList[originalIndex + 1] === (afterId ?? undefined)
    if (samePlace) return setOverride(null)

    setOverride(next) // keep the card where it was dropped until the server answers
    const status = statuses.find((s) => s.id === to)
    move.mutate(
      { id, ...(statusChanged && { statusId: to }), beforeId, afterId },
      {
        onSuccess: ({ warnings }) => {
          if (statusChanged) toast.success(`${issue.key} → ${status?.name}`)
          for (const w of warnings) toast.warning(`${w.statusName} is over its limit (${w.count}/${w.limit})`)
        },
        onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Could not move the issue'),
        onSettled: () => setOverride(null), // after the board has refetched, or snaps back on error
      },
    )
  }

  /* ------------------------------ Render ------------------------------ */

  if (!project) return <EmptyState className="h-full" icon={<SearchX />} title="Project not found" description={`No project with key “${key}” in this workspace.`} />

  const left = daysUntil(active?.endDate)
  const daysLeft = left === null ? null : Math.max(0, left)
  const people = config?.members.filter((m) => all.some((i) => i.assignee?.id === m.id)) ?? []
  const add = (statusId: string) => openNewIssue({ projectId: project.id, statusId, sprintId: active?.id })
  const dragging = dragId ? byId.get(dragId) : undefined

  if (!kanban && sprints.isSuccess && !active) {
    return (
      <Page title={`${project.name} board`}>
        <EmptyState
          icon={<IterationCw />}
          title="No active sprint"
          description="The board shows the active sprint. Plan issues into a sprint and start it from the backlog."
          action={<Button asChild variant="primary" size="sm"><Link to={`/p/${project.key}/backlog`}>Go to backlog</Link></Button>}
        />
      </Page>
    )
  }

  return (
    <Page
      title={kanban ? `${project.name} board` : active?.name ?? 'Board'}
      description={
        kanban ? 'Kanban board · every issue that has left the backlog'
          : active && <>{active.goal ? `Goal: ${active.goal} · ` : ''}{active.endDate ? `ends ${formatDate(active.endDate)}` : 'no end date'}</>
      }
      actions={
        active && (
          <div className="flex items-center gap-3">
          <div className="hidden w-44 sm:block">
            <div className="mb-1 flex justify-between text-[11px] text-fg-3 tabular">
              <span>{active.donePoints}/{active.points} pts done</span>
              {daysLeft !== null && <span>{daysLeft}d left</span>}
            </div>
            <Progress value={active.points ? active.donePoints / active.points : 0} size="sm" color={project.color} />
          </div>
          {can('sprint.manage', project.id) && <Button size="sm" variant="secondary" onClick={() => setDialog({ kind: 'complete', sprint: active })}><Flag />Complete sprint</Button>}
          </div>
        )
      }
      toolbar={
        <>
          <div className="w-56"><Input icon={<Search />} placeholder="Filter cards…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter cards" /></div>
          {user && (
            <Button variant={assignees.length === 1 && assignees[0] === user.id ? 'soft' : 'ghost'} size="sm"
              onClick={() => setAssignees((s) => (s.length === 1 && s[0] === user.id ? [] : [user.id]))}>
              <UserRound />Only mine
            </Button>
          )}
          <div className="flex items-center -space-x-1" role="group" aria-label="Filter by assignee">
            {people.map((m) => {
              const on = assignees.includes(m.id)
              return (
                <Tooltip key={m.id} content={m.name}>
                  <button
                    onClick={() => setAssignees((s) => (on ? s.filter((x) => x !== m.id) : [...s, m.id]))}
                    aria-pressed={on}
                    aria-label={`Filter by ${m.name}`}
                    className={cn('rounded-full ring-2 ring-canvas transition-transform hover:z-10 hover:-translate-y-0.5', on && 'z-10 ring-primary')}
                  >
                    <Avatar member={m} size="md" />
                  </button>
                </Tooltip>
              )
            })}
          </div>
          {(q || assignees.length > 0) && <Button variant="link" size="xs" onClick={() => { setQ(''); setAssignees([]) }}>Clear</Button>}
          {move.isPending && <span className="ml-auto text-xs text-fg-3">Saving…</span>}
        </>
      }
    >
      {board.isLoading || !config ? (
        <div className="flex gap-3 overflow-hidden">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-80 w-[280px] shrink-0 rounded-xl" />)}</div>
      ) : board.isError ? (
        <EmptyState icon={<Columns3 />} title="Could not load the board" description={board.error.message} />
      ) : (
        <DndContext sensors={can('issue.edit', project.id) ? sensors : []} collisionDetection={closestCorners} onDragStart={onDragStart} onDragOver={onDragOver} onDragEnd={onDragEnd}
          onDragCancel={() => { reset(); setOverride(null) }}>
          <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-4 md:-mx-8 md:px-8">
            {statuses.map((s) => (
              <Column key={s.id} status={s} ids={columns[s.id] ?? []} byId={byId} onOpen={(i) => openIssue(i.key)} onAdd={can('issue.create', project.id) ? () => add(s.id) : undefined}
                highlight={!!dragging && overCol === s.id && dragging.statusId !== s.id} />
            ))}
          </div>
          <DragOverlay dropAnimation={{ duration: 180, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }}>
            {dragging && <BoardCard issue={dragging} overlay />}
          </DragOverlay>
        </DndContext>
      )}
      <SprintDialogs state={dialog} onClose={() => setDialog(null)} project={project} sprints={sprints.data ?? []} />
    </Page>
  )
}
