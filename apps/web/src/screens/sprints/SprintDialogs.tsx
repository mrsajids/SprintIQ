/* eslint-disable react-refresh/only-export-components */
import { useState } from 'react'
import { toast } from 'sonner'
import { ApiError } from '@/api'
import { cn } from '@/lib/utils'
import { useWorkspaceConfig } from '@/features/app-config'
import { useSprintActions, type CompleteTarget, type Sprint } from '@/features/issues'
import type { ProjectSummary } from '@/features/projects'
import { Button, Dialog, DialogContent, DialogFooter, Field, Input, Textarea } from '@/design/ui'
import { useShell } from '@/shell/shell-context'
import { formatDate } from '../common'

export type SprintDialogState =
  | { kind: 'create' }
  | { kind: 'edit' | 'start' | 'complete'; sprint: Sprint }
  | null

const DAY = 86_400_000
const errorText = (e: unknown) => (e instanceof ApiError ? e.message : 'Something went wrong')
/** ISO date → value for <input type="date">. */
const toInput = (value: string | null | undefined) => (value ? value.slice(0, 10) : '')
const addDays = (input: string, days: number) => new Date(new Date(input).getTime() + days * DAY).toISOString().slice(0, 10)
const todayInput = () => new Date().toISOString().slice(0, 10)

function DateRange({ start, end, onStart, onEnd }: { start: string; end: string; onStart: (v: string) => void; onEnd: (v: string) => void }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <Field label="Start date"><Input type="date" value={start} onChange={(e) => onStart(e.target.value)} /></Field>
      <Field label="End date" hint={start && end && end < start ? 'Ends before it starts' : undefined}>
        <Input type="date" value={end} min={start || undefined} onChange={(e) => onEnd(e.target.value)} />
      </Field>
    </div>
  )
}

/* ------------------------------ Create / edit ------------------------------ */

function SprintForm({ project, sprint, onClose }: { project: ProjectSummary; sprint?: Sprint; onClose: () => void }) {
  const { workspace } = useShell()
  const actions = useSprintActions(workspace?.id, project.id)
  const [name, setName] = useState(sprint?.name ?? '')
  const [goal, setGoal] = useState(sprint?.goal ?? '')
  const [start, setStart] = useState(toInput(sprint?.startDate))
  const [end, setEnd] = useState(toInput(sprint?.endDate))
  const pending = actions.create.isPending || actions.update.isPending
  const invalid = (!!start && !!end && end < start) || (!!sprint && !name.trim())

  const submit = () => {
    if (invalid || pending) return
    const done = { onSuccess: () => { toast.success(sprint ? 'Sprint updated' : 'Sprint created'); onClose() }, onError: (e: unknown) => toast.error(errorText(e)) }
    const dates = { startDate: start || (sprint ? null : undefined), endDate: end || (sprint ? null : undefined) }
    if (sprint) actions.update.mutate({ id: sprint.id, name: name.trim(), goal: goal.trim() || null, ...(sprint.status !== 'COMPLETED' && dates) }, done)
    else actions.create.mutate({ name: name.trim() || undefined, goal: goal.trim() || null, ...dates }, done)
  }

  return (
    <DialogContent title={sprint ? `Edit ${sprint.name}` : 'Create sprint'} description={sprint ? undefined : 'Leave fields blank to use the defaults.'}>
      <form className="contents" onSubmit={(e) => { e.preventDefault(); submit() }}>
        <div className="grid gap-4 px-5 py-4">
          <Field label="Name"><Input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder={`${project.key} Sprint N`} maxLength={100} /></Field>
          <Field label="Goal"><Textarea rows={2} value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="What should this sprint achieve?" /></Field>
          {sprint?.status === 'COMPLETED' ? (
            <p className="text-xs text-fg-3">Dates of a completed sprint are fixed: {formatDate(sprint.startDate)} – {formatDate(sprint.endDate)}.</p>
          ) : (
            <DateRange start={start} end={end} onStart={setStart} onEnd={setEnd} />
          )}
          {!sprint && !start && <p className="-mt-2 text-xs text-fg-3">Without dates it starts the day after the latest sprint and runs the workspace's sprint length.</p>}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" disabled={invalid || pending}>{pending ? 'Saving…' : sprint ? 'Save' : 'Create sprint'}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}

/* ---------------------------------- Start ---------------------------------- */

function StartForm({ project, sprint, otherActive, onClose }: { project: ProjectSummary; sprint: Sprint; otherActive?: Sprint; onClose: () => void }) {
  const { workspace } = useShell()
  const { data: config } = useWorkspaceConfig(workspace?.id)
  const { start: startSprint } = useSprintActions(workspace?.id, project.id)
  const days = config?.workspace.settings?.defaultSprintDays ?? 14
  const initialStart = toInput(sprint.startDate) || todayInput()
  const [start, setStart] = useState(initialStart)
  const [end, setEnd] = useState(toInput(sprint.endDate) || addDays(initialStart, days))
  const [goal, setGoal] = useState(sprint.goal ?? '')
  const invalid = !start || !end || end < start || !!otherActive

  const submit = () =>
    !invalid &&
    startSprint.mutate(
      { id: sprint.id, startDate: start, endDate: end, goal: goal.trim() || null },
      { onSuccess: () => { toast.success(`${sprint.name} started`); onClose() }, onError: (e) => toast.error(errorText(e)) },
    )

  return (
    <DialogContent title={`Start ${sprint.name}`} description={`${sprint.issueCount} issue${sprint.issueCount === 1 ? '' : 's'} · ${sprint.points} points will be committed.`}>
      <form className="contents" onSubmit={(e) => { e.preventDefault(); submit() }}>
        <div className="grid gap-4 px-5 py-4">
          {otherActive && (
            <p className="rounded-lg border border-danger/30 bg-danger-soft px-3 py-2 text-[13px] text-danger">
              {otherActive.name} is still active. Complete it before starting another sprint.
            </p>
          )}
          {sprint.issueCount === 0 && !otherActive && (
            <p className="rounded-lg border border-warning/30 bg-warning-soft px-3 py-2 text-[13px] text-warning">This sprint has no issues yet. You can still start it and add work later.</p>
          )}
          <Field label="Goal"><Textarea autoFocus rows={2} value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="What should this sprint achieve?" /></Field>
          <DateRange start={start} end={end} onStart={setStart} onEnd={setEnd} />
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" disabled={invalid || startSprint.isPending}>{startSprint.isPending ? 'Starting…' : 'Start sprint'}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}

/* -------------------------------- Complete -------------------------------- */

function CompleteForm({ project, sprint, planned, onClose }: { project: ProjectSummary; sprint: Sprint; planned: Sprint[]; onClose: () => void }) {
  const { workspace } = useShell()
  const { complete } = useSprintActions(workspace?.id, project.id)
  const unfinished = sprint.issueCount - sprint.doneCount
  const [target, setTarget] = useState<CompleteTarget>('next')

  const options: { value: CompleteTarget; label: string; hint?: string }[] = [
    { value: 'next', label: planned[0] ? `Next sprint: ${planned[0].name}` : 'A new sprint', hint: planned[0] ? undefined : `Creates ${project.key} Sprint N` },
    ...planned.slice(1).map((s) => ({ value: s.id, label: s.name, hint: `${formatDate(s.startDate)} – ${formatDate(s.endDate)}` })),
    { value: 'backlog', label: 'The backlog' },
  ]

  const submit = () =>
    complete.mutate(
      { id: sprint.id, moveTo: unfinished ? target : 'backlog' },
      {
        onSuccess: (r) => {
          toast.success(`${sprint.name} completed`, { description: r.moved ? `${r.moved} unfinished issue${r.moved === 1 ? '' : 's'} moved` : 'Every issue was finished' })
          onClose()
        },
        onError: (e) => toast.error(errorText(e)),
      },
    )

  return (
    <DialogContent title={`Complete ${sprint.name}`} description={`${sprint.doneCount} of ${sprint.issueCount} issues done · ${sprint.donePoints} of ${sprint.points} points`}>
      <form className="contents" onSubmit={(e) => { e.preventDefault(); submit() }}>
        <div className="grid gap-3 px-5 py-4">
          {unfinished === 0 ? (
            <p className="text-[13px] text-fg-2">Every issue in this sprint is finished.</p>
          ) : (
            <fieldset className="grid gap-2">
              <legend className="mb-2 text-[13px] text-fg-2">Move the <span className="font-semibold text-fg">{unfinished} unfinished issue{unfinished === 1 ? '' : 's'}</span> to:</legend>
              {options.map((o) => (
                <label key={o.value} className={cn('flex cursor-pointer items-center gap-3 rounded-lg border p-3 transition-colors', target === o.value ? 'border-primary bg-primary-soft' : 'border-line hover:border-line-strong')}>
                  <input type="radio" name="moveTo" value={o.value} checked={target === o.value} onChange={() => setTarget(o.value)} className="accent-[var(--primary)]" />
                  <span className="min-w-0">
                    <span className="block text-[13px] font-medium">{o.label}</span>
                    {o.hint && <span className="block text-xs text-fg-3">{o.hint}</span>}
                  </span>
                </label>
              ))}
            </fieldset>
          )}
          <p className="text-xs text-fg-3">Finished issues stay in {sprint.name} for reports.</p>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" disabled={complete.isPending}>{complete.isPending ? 'Completing…' : 'Complete sprint'}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}

/** One host for every sprint dialog; forms mount on open so each opening starts fresh. */
export function SprintDialogs({ state, onClose, project, sprints }: { state: SprintDialogState; onClose: () => void; project: ProjectSummary; sprints: Sprint[] }) {
  const active = sprints.find((s) => s.status === 'ACTIVE')
  const planned = sprints.filter((s) => s.status === 'PLANNED')
  return (
    <Dialog open={!!state} onOpenChange={(o) => !o && onClose()}>
      {state?.kind === 'create' && <SprintForm project={project} onClose={onClose} />}
      {state?.kind === 'edit' && <SprintForm project={project} sprint={state.sprint} onClose={onClose} />}
      {state?.kind === 'start' && <StartForm project={project} sprint={state.sprint} otherActive={active && active.id !== state.sprint.id ? active : undefined} onClose={onClose} />}
      {state?.kind === 'complete' && <CompleteForm project={project} sprint={state.sprint} planned={planned} onClose={onClose} />}
    </Dialog>
  )
}

/** Confirms, then deletes a planned sprint (its issues go to the backlog). */
export function useDeleteSprint(project: ProjectSummary | undefined) {
  const { workspace } = useShell()
  const { remove } = useSprintActions(workspace?.id, project?.id)
  return (sprint: Sprint) => {
    const note = sprint.issueCount ? ` Its ${sprint.issueCount} issue${sprint.issueCount === 1 ? '' : 's'} will go back to the backlog.` : ''
    if (!window.confirm(`Delete ${sprint.name}?${note}`)) return
    remove.mutate(sprint.id, { onSuccess: () => toast.success(`${sprint.name} deleted`), onError: (e) => toast.error(errorText(e)) })
  }
}
