import { useState } from 'react'
import { toast } from 'sonner'
import { Plus } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { IssueTypeRow, PriorityRow, WorkspaceConfig } from '@/features/app-config'
import { useSettingsActions } from '@/features/settings'
import { Badge, Button, IssueTypeIcon, PriorityIcon, Switch, TYPE_ICONS } from '@/design/ui'
import { ColorInput, DeleteButton, DeleteDialog, NameInput, Section, SortableRows, fail, selectCls } from './parts'

const LEVELS = [{ value: 'EPIC', label: 'Epic' }, { value: 'STANDARD', label: 'Standard' }, { value: 'SUBTASK', label: 'Subtask' }] as const
const PRIORITY_ICONS = [
  { value: 'alert-octagon', label: 'Urgent badge' }, { value: 'signal-high', label: '3 bars' },
  { value: 'signal-medium', label: '2 bars' }, { value: 'signal-low', label: '1 bar' },
]

/* ------------------------------- Issue types ------------------------------ */

export function IssueTypeSettings({ config, canEdit }: { config: WorkspaceConfig; canEdit: boolean }) {
  const actions = useSettingsActions(config.workspace.id)
  const [removing, setRemoving] = useState<IssueTypeRow | null>(null)
  const [adding, setAdding] = useState({ name: '', icon: 'check-square', color: '#3b82f6', level: 'STANDARD' })
  const types = config.issueTypes
  const update = (id: string, patch: { name?: string; icon?: string; color?: string; level?: string; isDefault?: true }) =>
    actions.updateType.mutate({ id, ...patch }, { onError: fail })
  const lastStandard = (t: IssueTypeRow) => t.level === 'STANDARD' && types.filter((x) => x.level === 'STANDARD').length === 1
  const add = (e: React.FormEvent) => {
    e.preventDefault()
    if (!adding.name.trim()) return
    actions.addType.mutate({ ...adding, name: adding.name.trim() }, { onSuccess: () => setAdding((a) => ({ ...a, name: '' })), onError: fail })
  }

  return (
    <Section title="Issue types" description="Epics group issues, standard types are the everyday work, subtasks sit under an issue. The default is picked for new issues.">
      <fieldset disabled={!canEdit} className="contents">
        <SortableRows items={types} enabled={canEdit} onReorder={(ids) => actions.orderTypes.mutate(ids, { onError: fail })}>
          {(t) => (
            <div className="grid flex-1 grid-cols-[24px_minmax(0,1fr)_150px_120px_110px_28px] items-center gap-2">
              <IssueTypeIcon type={t} size={18} />
              <span className="flex min-w-0 items-center gap-1">
                <ColorInput label={`${t.name} colour`} value={t.color} onSave={(color) => update(t.id, { color })} />
                <NameInput label={`${t.name} name`} value={t.name} onSave={(name) => update(t.id, { name })} className="flex-1" />
              </span>
              <select aria-label={`${t.name} icon`} className={selectCls} value={t.icon} onChange={(e) => update(t.id, { icon: e.target.value })}>
                {Object.keys(TYPE_ICONS).map((i) => <option key={i} value={i}>{i}</option>)}
              </select>
              <select aria-label={`${t.name} level`} className={selectCls} value={t.level} onChange={(e) => update(t.id, { level: e.target.value })}>
                {LEVELS.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
              </select>
              <span>
                {t.isDefault ? <Badge tone="primary">Default</Badge>
                  : canEdit && t.level === 'STANDARD' && <Button variant="ghost" size="xs" className="text-fg-3" onClick={() => update(t.id, { isDefault: true })}>Make default</Button>}
              </span>
              {canEdit && <DeleteButton label={`Delete ${t.name}`} onClick={() => setRemoving(t)} disabled={t.isDefault || lastStandard(t)}
                reason={t.isDefault ? 'Make another type the default first' : lastStandard(t) ? 'The workspace needs a standard type' : undefined} />}
            </div>
          )}
        </SortableRows>
        {canEdit && (
          <form onSubmit={add} className="mt-3 flex flex-wrap items-center gap-2">
            <IssueTypeIcon type={{ ...adding, name: adding.name || 'New type' }} size={18} />
            <ColorInput label="New type colour" value={adding.color} onSave={(color) => setAdding((a) => ({ ...a, color }))} />
            <input aria-label="New type name" placeholder="New issue type" maxLength={40} value={adding.name} onChange={(e) => setAdding((a) => ({ ...a, name: e.target.value }))} className={cn(selectCls, 'w-52')} />
            <select aria-label="New type icon" className={selectCls} value={adding.icon} onChange={(e) => setAdding((a) => ({ ...a, icon: e.target.value }))}>
              {Object.keys(TYPE_ICONS).map((i) => <option key={i} value={i}>{i}</option>)}
            </select>
            <select aria-label="New type level" className={selectCls} value={adding.level} onChange={(e) => setAdding((a) => ({ ...a, level: e.target.value }))}>
              {LEVELS.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
            </select>
            <Button type="submit" size="sm" disabled={!adding.name.trim() || actions.addType.isPending}><Plus />Add type</Button>
          </form>
        )}
      </fieldset>
      <DeleteDialog open={!!removing} onOpenChange={(o) => !o && setRemoving(null)} title={`Delete “${removing?.name}”`} what="type"
        options={types.filter((t) => t.id !== removing?.id && t.level === removing?.level).map((t) => ({ value: t.id, label: t.name }))}
        pending={actions.deleteType.isPending}
        onConfirm={(moveTo) => removing && actions.deleteType.mutate({ id: removing.id, moveTo: moveTo ?? undefined }, {
          onSuccess: () => { toast.success(`${removing.name} deleted`); setRemoving(null) }, onError: fail,
        })} />
    </Section>
  )
}

/* ------------------------------- Priorities ------------------------------- */

export function PrioritySettings({ config, canEdit }: { config: WorkspaceConfig; canEdit: boolean }) {
  const actions = useSettingsActions(config.workspace.id)
  const [removing, setRemoving] = useState<PriorityRow | null>(null)
  const [adding, setAdding] = useState({ name: '', color: '#f59e0b', icon: 'signal-medium' })
  const update = (id: string, patch: { name?: string; color?: string; icon?: string | null; isDefault?: boolean }) =>
    actions.updatePriority.mutate({ id, ...patch }, { onError: fail })
  const add = (e: React.FormEvent) => {
    e.preventDefault()
    if (!adding.name.trim()) return
    actions.addPriority.mutate({ ...adding, name: adding.name.trim() }, { onSuccess: () => setAdding((a) => ({ ...a, name: '' })), onError: fail })
  }

  return (
    <Section title="Priorities" description="Ordered from most to least urgent. The default is given to new issues; with no default, new issues start without a priority.">
      <fieldset disabled={!canEdit} className="contents">
        <SortableRows items={config.priorities} enabled={canEdit} onReorder={(ids) => actions.orderPriorities.mutate(ids, { onError: fail })}>
          {(p) => (
            <div className="grid flex-1 grid-cols-[24px_minmax(0,1fr)_150px_120px_28px] items-center gap-2">
              <PriorityIcon priority={p} />
              <span className="flex min-w-0 items-center gap-1">
                <ColorInput label={`${p.name} colour`} value={p.color} onSave={(color) => update(p.id, { color })} />
                <NameInput label={`${p.name} name`} value={p.name} onSave={(name) => update(p.id, { name })} className="flex-1" />
              </span>
              <select aria-label={`${p.name} icon`} className={selectCls} value={p.icon ?? 'signal-medium'} onChange={(e) => update(p.id, { icon: e.target.value })}>
                {PRIORITY_ICONS.map((i) => <option key={i.value} value={i.value}>{i.label}</option>)}
              </select>
              <label className="flex items-center gap-2 text-xs text-fg-2">
                <Switch checked={p.isDefault} disabled={!canEdit} onCheckedChange={(v) => update(p.id, { isDefault: v })} aria-label={`${p.name} is the default`} />
                Default
              </label>
              {canEdit && <DeleteButton label={`Delete ${p.name}`} onClick={() => setRemoving(p)} />}
            </div>
          )}
        </SortableRows>
        {canEdit && (
          <form onSubmit={add} className="mt-3 flex flex-wrap items-center gap-2">
            <PriorityIcon priority={{ ...adding, name: adding.name || 'New' }} />
            <ColorInput label="New priority colour" value={adding.color} onSave={(color) => setAdding((a) => ({ ...a, color }))} />
            <input aria-label="New priority name" placeholder="New priority" maxLength={40} value={adding.name} onChange={(e) => setAdding((a) => ({ ...a, name: e.target.value }))} className={cn(selectCls, 'w-52')} />
            <select aria-label="New priority icon" className={selectCls} value={adding.icon} onChange={(e) => setAdding((a) => ({ ...a, icon: e.target.value }))}>
              {PRIORITY_ICONS.map((i) => <option key={i.value} value={i.value}>{i.label}</option>)}
            </select>
            <Button type="submit" size="sm" disabled={!adding.name.trim() || actions.addPriority.isPending}><Plus />Add priority</Button>
          </form>
        )}
      </fieldset>
      <DeleteDialog open={!!removing} onOpenChange={(o) => !o && setRemoving(null)} title={`Delete “${removing?.name}”`} what="priority"
        options={config.priorities.filter((p) => p.id !== removing?.id).map((p) => ({ value: p.id, label: p.name }))}
        allowNone noneLabel="No priority" pending={actions.deletePriority.isPending}
        onConfirm={(moveTo) => removing && actions.deletePriority.mutate({ id: removing.id, moveTo }, {
          onSuccess: () => { toast.success(`${removing.name} deleted`); setRemoving(null) }, onError: fail,
        })} />
    </Section>
  )
}

/* --------------------------------- Labels --------------------------------- */

export function LabelSettings({ config, canEdit, canCreate }: { config: WorkspaceConfig; canEdit: boolean; canCreate: boolean }) {
  const actions = useSettingsActions(config.workspace.id)
  const [adding, setAdding] = useState({ name: '', color: '#64748b' })
  const add = (e: React.FormEvent) => {
    e.preventDefault()
    if (!adding.name.trim()) return
    actions.addLabel.mutate({ ...adding, name: adding.name.trim() }, { onSuccess: () => setAdding((a) => ({ ...a, name: '' })), onError: fail })
  }
  const remove = (l: { id: string; name: string }) => {
    if (!window.confirm(`Delete the label “${l.name}”? It is removed from every issue.`)) return
    actions.deleteLabel.mutate(l.id, { onSuccess: () => toast.success(`${l.name} deleted`), onError: fail })
  }
  return (
    <Section title="Labels" description="Tags for issues across every project, sorted by name.">
      <div className="overflow-hidden rounded-xl border border-line">
        {config.labels.length === 0 && <p className="px-4 py-5 text-center text-[13px] text-fg-3">No labels yet.</p>}
        <fieldset disabled={!canEdit} className="contents">
          {config.labels.map((l) => (
            <div key={l.id} className="flex items-center gap-2 border-b border-line px-3 py-1.5 last:border-0">
              <ColorInput label={`${l.name} colour`} value={l.color} onSave={(color) => actions.updateLabel.mutate({ id: l.id, color }, { onError: fail })} />
              <NameInput label={`${l.name} name`} value={l.name} onSave={(name) => actions.updateLabel.mutate({ id: l.id, name }, { onError: fail })} className="flex-1" />
              {canEdit && <DeleteButton label={`Delete ${l.name}`} onClick={() => remove(l)} />}
            </div>
          ))}
        </fieldset>
      </div>
      {canCreate && (
        <form onSubmit={add} className="mt-3 flex items-center gap-2">
          <ColorInput label="New label colour" value={adding.color} onSave={(color) => setAdding((a) => ({ ...a, color }))} />
          <input aria-label="New label name" placeholder="New label" maxLength={40} value={adding.name} onChange={(e) => setAdding((a) => ({ ...a, name: e.target.value }))} className={cn(selectCls, 'w-52')} />
          <Button type="submit" size="sm" disabled={!adding.name.trim() || actions.addLabel.isPending}><Plus />Add label</Button>
        </form>
      )}
    </Section>
  )
}
