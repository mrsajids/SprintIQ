import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Flag, IterationCw, MoreHorizontal, Pencil, Play, Plus, SearchX, Trash2 } from 'lucide-react'
import { daysUntil } from '@/lib/utils'
import { useSprints, type Sprint } from '@/features/issues'
import { Badge, Button, Card, EmptyState, Menu, MenuContent, MenuItem, MenuTrigger, Progress, Skeleton } from '@/design/ui'
import { useShell } from '@/shell/shell-context'
import { Page, formatDate } from '../common'
import { SprintDialogs, useDeleteSprint, type SprintDialogState } from './SprintDialogs'

const TONE = { ACTIVE: 'success', PLANNED: 'neutral', COMPLETED: 'info' } as const
const LABEL = { ACTIVE: 'Active', PLANNED: 'Planned', COMPLETED: 'Completed' } as const

function SprintCard({ sprint, blocked, onDialog, onDelete, projectKey, canPlan }: {
  sprint: Sprint
  canPlan: boolean
  blocked: boolean
  onDialog: (state: SprintDialogState) => void
  onDelete: (sprint: Sprint) => void
  projectKey: string
}) {
  const left = sprint.status === 'ACTIVE' && sprint.endDate ? daysUntil(sprint.endDate) : null
  return (
    <Card className="p-4">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="truncate text-[14px] font-semibold">{sprint.name}</h3>
            <Badge tone={TONE[sprint.status]}>{LABEL[sprint.status]}</Badge>
            {left !== null && <span className="text-xs text-fg-3">{left < 0 ? `${-left}d overdue` : `${left}d left`}</span>}
          </div>
          <p className="mt-0.5 text-xs text-fg-3">
            {formatDate(sprint.startDate)} – {formatDate(sprint.endDate)}
            {sprint.completedAt && ` · completed ${formatDate(sprint.completedAt)}`}
          </p>
          {sprint.goal && <p className="mt-2 text-[13px] text-fg-2">{sprint.goal}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {sprint.status === 'ACTIVE' && (
            <>
              <Button size="xs" variant="secondary" asChild><Link to={`/p/${projectKey}/board`}>Board</Link></Button>
              {canPlan && <Button size="xs" onClick={() => onDialog({ kind: 'complete', sprint })}><Flag />Complete</Button>}
            </>
          )}
          {canPlan && sprint.status === 'PLANNED' && (
            <Button size="xs" variant="secondary" disabled={blocked} title={blocked ? 'Another sprint is active' : undefined}
              onClick={() => onDialog({ kind: 'start', sprint })}><Play />Start</Button>
          )}
          {canPlan && (
            <Menu>
              <MenuTrigger asChild><Button variant="ghost" size="icon-xs" aria-label={`${sprint.name} actions`}><MoreHorizontal /></Button></MenuTrigger>
              <MenuContent align="end" className="w-44">
                <MenuItem onSelect={() => onDialog({ kind: 'edit', sprint })}><Pencil />Edit sprint</MenuItem>
                {sprint.status === 'PLANNED' && <MenuItem danger onSelect={() => onDelete(sprint)}><Trash2 />Delete sprint</MenuItem>}
              </MenuContent>
            </Menu>
          )}
        </div>
      </div>
      <div className="mt-4 flex items-center gap-4 text-xs text-fg-2 tabular">
        <span>{sprint.doneCount}/{sprint.issueCount} issues done</span>
        <span>{sprint.donePoints}/{sprint.points} pts</span>
        {sprint.committedPoints !== null && <span className="text-fg-3">committed {sprint.committedPoints} pts</span>}
      </div>
      <Progress className="mt-2" size="sm" value={sprint.points ? sprint.donePoints / sprint.points : 0} />
    </Card>
  )
}

export function SprintsPage() {
  const { key } = useParams()
  const { projects, can } = useShell()
  const project = projects.find((p) => p.key === key)
  const sprints = useSprints(project?.id)
  const deleteSprint = useDeleteSprint(project)
  const [dialog, setDialog] = useState<SprintDialogState>(null)

  if (!project) return <EmptyState className="h-full" icon={<SearchX />} title="Project not found" description={`No project with key “${key}” in this workspace.`} />
  if (project.method === 'KANBAN')
    return <EmptyState className="h-full" icon={<IterationCw />} title="No sprints in Kanban" description="This project uses continuous flow. Switch it to Scrum in project settings to plan sprints." />

  const list = sprints.data ?? []
  const canPlan = can('sprint.manage', project.id)
  const active = list.some((s) => s.status === 'ACTIVE')
  const groups = [
    { title: 'Active', items: list.filter((s) => s.status === 'ACTIVE') },
    { title: 'Planned', items: list.filter((s) => s.status === 'PLANNED') },
    { title: 'Completed', items: list.filter((s) => s.status === 'COMPLETED') },
  ].filter((g) => g.items.length)

  return (
    <Page
      title="Sprints"
      description={`${project.name} · ${list.length} sprint${list.length === 1 ? '' : 's'}`}
      actions={canPlan && <Button variant="primary" onClick={() => setDialog({ kind: 'create' })}><Plus />Create sprint</Button>}
    >
      {sprints.isLoading ? (
        <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-32 rounded-xl" />)}</div>
      ) : !list.length ? (
        <EmptyState icon={<IterationCw />} title="No sprints yet" description="Create a sprint, then drag issues into it from the backlog."
          action={canPlan && <Button variant="primary" onClick={() => setDialog({ kind: 'create' })}><Plus />Create sprint</Button>} />
      ) : (
        <div className="space-y-6">
          {groups.map((g) => (
            <section key={g.title} aria-label={`${g.title} sprints`}>
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-fg-3">{g.title} · {g.items.length}</h2>
              <div className="space-y-3">
                {g.items.map((s) => <SprintCard key={s.id} sprint={s} blocked={active} onDialog={setDialog} onDelete={deleteSprint} projectKey={project.key} canPlan={canPlan} />)}
              </div>
            </section>
          ))}
        </div>
      )}
      <SprintDialogs state={dialog} onClose={() => setDialog(null)} project={project} sprints={list} />
    </Page>
  )
}
