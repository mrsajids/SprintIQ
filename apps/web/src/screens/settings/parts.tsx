/* eslint-disable react-refresh/only-export-components */
// Shared building blocks of the settings tabs.
import { useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { DndContext, KeyboardSensor, MouseSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { GripVertical, Trash2 } from 'lucide-react'
import { ApiError } from '@/api'
import { cn } from '@/lib/utils'
import { Button, Card, CardHeader, Dialog, DialogContent, DialogFooter, Tooltip } from '@/design/ui'

export const errorText = (e: unknown) => (e instanceof ApiError ? e.message : 'Something went wrong')
export const fail = (e: unknown) => toast.error(errorText(e))
export const selectCls = 'h-8 rounded-md border border-line bg-surface px-2 text-[13px] text-fg outline-none focus:border-primary disabled:opacity-60'
export const inputCls = 'h-8 min-w-0 rounded-md border border-transparent bg-transparent px-2 text-[13px] text-fg outline-none hover:border-line focus:border-primary disabled:hover:border-transparent'

/** A text field that saves on Enter or blur, and only when the value changed. */
export function NameInput({ value, onSave, label, className, maxLength = 40 }: { value: string; onSave: (v: string) => void; label: string; className?: string; maxLength?: number }) {
  const [draft, setDraft] = useState<string | null>(null)
  const commit = () => {
    const next = draft?.trim()
    setDraft(null)
    if (next && next !== value) onSave(next)
  }
  return (
    <input aria-label={label} value={draft ?? value} maxLength={maxLength} className={cn(inputCls, className)}
      onChange={(e) => setDraft(e.target.value)} onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { setDraft(null); e.currentTarget.blur() } }} />
  )
}

/** A colour swatch over a native colour input; saves when the picker closes. */
export function ColorInput({ value, onSave, label }: { value: string; onSave: (v: string) => void; label: string }) {
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <label className="relative inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md hover:bg-subtle has-[:disabled]:cursor-default">
      <span className="size-4 rounded-full ring-1 ring-black/10" style={{ background: draft ?? value }} />
      <input type="color" aria-label={label} value={draft ?? value} className="absolute inset-0 cursor-pointer opacity-0 disabled:cursor-default"
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => { if (draft && draft !== value) onSave(draft); setDraft(null) }} />
    </label>
  )
}

export function Section({ title, description, actions, children }: { title: string; description?: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <Card>
      <CardHeader className="pb-3" title={title} description={description} actions={actions} />
      <div className="px-4 pb-4">{children}</div>
    </Card>
  )
}

function SortableRow({ id, enabled, children }: { id: string; enabled: boolean; children: ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id, disabled: !enabled })
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn('flex items-center gap-2 border-b border-line bg-surface px-2 py-1.5 last:border-0', isDragging && 'relative z-10 shadow-app-lg')}>
      {enabled ? (
        <button {...attributes} {...listeners} aria-label="Drag to reorder" className="flex size-6 shrink-0 cursor-grab items-center justify-center rounded text-fg-3 hover:bg-subtle active:cursor-grabbing">
          <GripVertical className="size-4" />
        </button>
      ) : <span className="w-6 shrink-0" />}
      {children}
    </div>
  )
}

/** A list reordered by drag (or Space + arrow keys); the new order is saved with `onReorder`. */
export function SortableRows<T extends { id: string }>({ items, enabled, onReorder, children }: {
  items: T[]
  enabled: boolean
  onReorder: (ids: string[]) => void
  children: (item: T) => ReactNode
}) {
  const [order, setOrder] = useState<string[] | null>(null)
  const sensors = useSensors(useSensor(MouseSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }))
  const ids = order && order.length === items.length && items.every((i) => order.includes(i.id)) ? order : items.map((i) => i.id)
  const byId = new Map(items.map((i) => [i.id, i]))
  const onEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    const next = arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id)))
    setOrder(next)
    onReorder(next)
  }
  return (
    <div className="overflow-hidden rounded-xl border border-line">
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onEnd}>
        <SortableContext items={ids} strategy={verticalListSortingStrategy}>
          {ids.map((id) => <SortableRow key={id} id={id} enabled={enabled}>{children(byId.get(id)!)}</SortableRow>)}
        </SortableContext>
      </DndContext>
    </div>
  )
}

export function DeleteButton({ label, onClick, disabled, reason }: { label: string; onClick: () => void; disabled?: boolean; reason?: string }) {
  const button = <Button variant="ghost" size="icon-xs" aria-label={label} disabled={disabled} onClick={onClick}><Trash2 /></Button>
  return reason ? <Tooltip content={reason}><span>{button}</span></Tooltip> : button
}

/** Confirms a delete and asks where the item's issues go. */
export function DeleteDialog({ open, onOpenChange, title, what, options, allowNone, noneLabel, onConfirm, pending }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  what: string
  options: { value: string; label: string }[]
  allowNone?: boolean
  noneLabel?: string
  onConfirm: (moveTo: string | null) => void
  pending?: boolean
}) {
  const [target, setTarget] = useState<string>('')
  const value = target || (allowNone ? '' : options[0]?.value ?? '')
  return (
    <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) setTarget('') }}>
      <DialogContent title={title} description={`Issues that use this ${what} move to the ${what} you choose. This cannot be undone.`} size="sm">
        <div className="px-5 pb-4">
          <label className="grid gap-1.5 text-[13px]">
            <span className="font-medium text-fg">Move its issues to</span>
            <select className={selectCls} value={value} onChange={(e) => setTarget(e.target.value)}>
              {allowNone && <option value="">{noneLabel ?? 'None'}</option>}
              {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </label>
          {!allowNone && options.length === 0 && <p className="mt-2 text-xs text-danger">There is nothing to move its issues to. Add another {what} first.</p>}
        </div>
        <DialogFooter>
          <Button variant="secondary" size="sm" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="danger" size="sm" disabled={pending || (!allowNone && !value)} onClick={() => onConfirm(value || null)}>Delete</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
