import { useState } from 'react'
import { toast } from 'sonner'
import { Plus } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { WorkspaceConfig, WorkflowStatus } from '@/features/app-config'
import { useSettingsActions, useTransitions, type Transition } from '@/features/settings'
import { Badge, Button, Skeleton, StatusIcon, Tooltip } from '@/design/ui'
import { ColorInput, DeleteButton, DeleteDialog, NameInput, Section, SortableRows, fail, inputCls, selectCls } from './parts'

const CATEGORIES = [
  { value: 'BACKLOG', label: 'Backlog' }, { value: 'TODO', label: 'To Do' }, { value: 'IN_PROGRESS', label: 'In Progress' },
  { value: 'REVIEW', label: 'Review' }, { value: 'DONE', label: 'Done' }, { value: 'CANCELED', label: 'Canceled' },
] as const
const REQUIRED = ['TODO', 'IN_PROGRESS', 'DONE']

function WipInput({ status, onSave }: { status: WorkflowStatus; onSave: (v: number | null) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  const commit = () => {
    if (draft === null) return
    const n = draft.trim() === '' ? null : Math.round(Number(draft))
    setDraft(null)
    if (n !== null && (!Number.isFinite(n) || n < 1)) return toast.error('WIP limit must be a whole number of at least 1, or blank for none')
    if (n !== status.wipLimit) onSave(n)
  }
  return (
    <input aria-label={`${status.name} WIP limit`} inputMode="numeric" placeholder="—" value={draft ?? (status.wipLimit ?? '')}
      className={cn(inputCls, 'w-14 text-center tabular')} onChange={(e) => setDraft(e.target.value)} onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
  )
}

function StatusesSection({ workspaceId, workflow, canEdit }: { workspaceId: string; workflow: WorkspaceConfig['workflows'][number]; canEdit: boolean }) {
  const actions = useSettingsActions(workspaceId)
  const [removing, setRemoving] = useState<WorkflowStatus | null>(null)
  const [adding, setAdding] = useState({ name: '', category: 'TODO', color: '#94a3b8' })
  const statuses = workflow.statuses
  const update = (id: string, patch: { name?: string; category?: string; color?: string; wipLimit?: number | null; isInitial?: true }) =>
    actions.updateStatus.mutate({ id, ...patch }, { onError: fail })
  const lastOf = (s: WorkflowStatus) => REQUIRED.includes(s.category) && statuses.filter((x) => x.category === s.category).length === 1

  const add = (e: React.FormEvent) => {
    e.preventDefault()
    if (!adding.name.trim()) return
    actions.addStatus.mutate({ workflowId: workflow.id, ...adding, name: adding.name.trim() }, {
      onSuccess: () => setAdding((a) => ({ ...a, name: '' })), onError: fail,
    })
  }

  return (
    <Section title="Statuses" description="The columns of every board, in order. Drag to reorder. A WIP limit warns when a column holds too many issues.">
      <fieldset disabled={!canEdit} className="contents">
        <div className="mb-1.5 grid grid-cols-[24px_28px_minmax(0,1fr)_140px_56px_96px_28px] items-center gap-2 px-2 text-[11px] font-medium uppercase tracking-wide text-fg-3">
          <span /><span /><span>Name</span><span>Category</span><span className="text-center">WIP</span><span /><span />
        </div>
        <SortableRows items={statuses} enabled={canEdit} onReorder={(ids) => actions.orderStatuses.mutate({ workflowId: workflow.id, ids }, { onError: fail })}>
          {(s) => (
            <div className="grid flex-1 grid-cols-[28px_minmax(0,1fr)_140px_56px_96px_28px] items-center gap-2">
              <span className="flex items-center gap-0.5"><StatusIcon category={s.category} color={s.color} /></span>
              <span className="flex min-w-0 items-center gap-1">
                <ColorInput label={`${s.name} colour`} value={s.color} onSave={(color) => update(s.id, { color })} />
                <NameInput label={`${s.name} name`} value={s.name} onSave={(name) => update(s.id, { name })} className="flex-1" />
              </span>
              <select aria-label={`${s.name} category`} className={selectCls} value={s.category} onChange={(e) => update(s.id, { category: e.target.value })}>
                {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
              <WipInput status={s} onSave={(wipLimit) => update(s.id, { wipLimit })} />
              <span>
                {s.isInitial ? <Badge tone="primary">New issues</Badge>
                  : canEdit && <Button variant="ghost" size="xs" className="text-fg-3" onClick={() => update(s.id, { isInitial: true })}>Start here</Button>}
              </span>
              {canEdit && <DeleteButton label={`Delete ${s.name}`} onClick={() => setRemoving(s)} disabled={lastOf(s)}
                reason={lastOf(s) ? `The workflow needs at least one ${CATEGORIES.find((c) => c.value === s.category)?.label} status` : undefined} />}
            </div>
          )}
        </SortableRows>
        {canEdit && (
          <form onSubmit={add} className="mt-3 flex flex-wrap items-center gap-2">
            <ColorInput label="New status colour" value={adding.color} onSave={(color) => setAdding((a) => ({ ...a, color }))} />
            <input aria-label="New status name" placeholder="New status" maxLength={40} value={adding.name} onChange={(e) => setAdding((a) => ({ ...a, name: e.target.value }))}
              className={cn(selectCls, 'w-56')} />
            <select aria-label="New status category" className={selectCls} value={adding.category} onChange={(e) => setAdding((a) => ({ ...a, category: e.target.value }))}>
              {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
            <Button type="submit" size="sm" disabled={!adding.name.trim() || actions.addStatus.isPending}><Plus />Add status</Button>
          </form>
        )}
      </fieldset>
      <DeleteDialog open={!!removing} onOpenChange={(o) => !o && setRemoving(null)} title={`Delete “${removing?.name}”`} what="status"
        options={statuses.filter((s) => s.id !== removing?.id).map((s) => ({ value: s.id, label: s.name }))}
        pending={actions.deleteStatus.isPending}
        onConfirm={(moveTo) => removing && actions.deleteStatus.mutate({ id: removing.id, moveTo: moveTo ?? undefined }, {
          onSuccess: () => { toast.success(`${removing.name} deleted`); setRemoving(null) }, onError: fail,
        })} />
    </Section>
  )
}

/** A grid of allowed moves: tick "from → to". A row with nothing ticked allows any move from that status. */
function TransitionsSection({ workspaceId, workflow, canEdit }: { workspaceId: string; workflow: WorkspaceConfig['workflows'][number]; canEdit: boolean }) {
  const { data, isLoading } = useTransitions(workflow.id)
  const actions = useSettingsActions(workspaceId)
  const [draft, setDraft] = useState<Transition[] | null>(null)
  const current = draft ?? data ?? []
  const has = (from: string, to: string) => current.some((t) => t.from === from && t.to === to)
  const toggle = (from: string, to: string) =>
    setDraft(has(from, to) ? current.filter((t) => !(t.from === from && t.to === to)) : [...current, { from, to }])
  const statuses = workflow.statuses
  const dirty = draft !== null
  const save = () => actions.saveTransitions.mutate({ workflowId: workflow.id, transitions: current }, {
    onSuccess: () => { setDraft(null); toast.success('Allowed moves saved') }, onError: fail,
  })

  return (
    <Section title="Allowed moves" description="Tick where an issue may move. A status with nothing ticked allows any move. Board drags and issue edits both follow these rules."
      actions={canEdit && (
        <>
          {dirty && <Button size="xs" variant="ghost" onClick={() => setDraft(null)}>Discard</Button>}
          <Button size="xs" disabled={!dirty || actions.saveTransitions.isPending} onClick={save}>Save</Button>
        </>
      )}>
      {isLoading ? <Skeleton className="h-40 w-full" /> : (
        <div className="overflow-auto rounded-xl border border-line">
          <table className="text-[13px]">
            <thead>
              <tr className="border-b border-line">
                <th className="sticky left-0 bg-surface px-3 py-2 text-left text-[11px] font-medium uppercase tracking-wide text-fg-3">From ↓ · To →</th>
                {statuses.map((s) => (
                  <th key={s.id} className="px-2 py-2 text-[11px] font-medium text-fg-2">
                    <span className="flex flex-col items-center gap-1"><StatusIcon category={s.category} color={s.color} /><span className="max-w-[84px] truncate">{s.name}</span></span>
                  </th>
                ))}
                <th className="px-3 py-2 text-left text-[11px] font-medium uppercase tracking-wide text-fg-3">Rule</th>
              </tr>
            </thead>
            <tbody>
              {statuses.map((from) => {
                const any = !statuses.some((to) => has(from.id, to.id))
                return (
                  <tr key={from.id} className="border-b border-line last:border-0">
                    <th className="sticky left-0 bg-surface px-3 py-1.5 text-left font-normal">
                      <span className="flex items-center gap-2"><StatusIcon category={from.category} color={from.color} />{from.name}</span>
                    </th>
                    {statuses.map((to) => (
                      <td key={to.id} className="px-2 py-1.5 text-center">
                        {from.id === to.id ? <span className="text-fg-3">—</span> : (
                          <input type="checkbox" aria-label={`Allow ${from.name} to ${to.name}`} disabled={!canEdit} checked={has(from.id, to.id)}
                            onChange={() => toggle(from.id, to.id)} className="size-4 accent-[var(--primary)]" />
                        )}
                      </td>
                    ))}
                    <td className="px-3 py-1.5 text-xs text-fg-3">
                      {any ? <Tooltip content="Nothing ticked: issues can move anywhere from here"><span>Any move</span></Tooltip>
                        : `${statuses.filter((to) => has(from.id, to.id)).length} allowed`}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  )
}

export function WorkflowSettings({ config, canEdit }: { config: WorkspaceConfig; canEdit: boolean }) {
  const workflow = config.workflows.find((w) => w.isDefault) ?? config.workflows[0]
  if (!workflow) return null
  return (
    <div className="space-y-4">
      <StatusesSection workspaceId={config.workspace.id} workflow={workflow} canEdit={canEdit} />
      <TransitionsSection key={workflow.id} workspaceId={config.workspace.id} workflow={workflow} canEdit={canEdit} />
    </div>
  )
}
