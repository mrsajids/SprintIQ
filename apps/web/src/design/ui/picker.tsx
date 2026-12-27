// Searchable, keyboard-driven single/multi select in a popover (Linear-style property picker).
import { useEffect, useMemo, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { Check, Search } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Popover, PopoverContent, PopoverTrigger } from './overlay'

export interface PickerItem<V extends string = string> {
  value: V
  label: string
  icon?: ReactNode
  hint?: ReactNode
  keywords?: string
}

interface BaseProps<V extends string> {
  items: PickerItem<V>[]
  children: ReactNode // trigger (rendered asChild)
  placeholder?: string
  align?: 'start' | 'center' | 'end'
  emptyText?: string
  width?: number
}
type SingleProps<V extends string> = BaseProps<V> & { multiple?: false; value: V | null; onChange: (v: V) => void }
type MultiProps<V extends string> = BaseProps<V> & { multiple: true; value: V[]; onChange: (v: V[]) => void }

export function Picker<V extends string>(props: SingleProps<V> | MultiProps<V>) {
  const { items, children, placeholder = 'Search…', align = 'start', emptyText = 'No results', width = 240 } = props
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [active, setActive] = useState(0)
  const listRef = useRef<HTMLDivElement>(null)

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase()
    if (!s) return items
    return items.filter((i) => `${i.label} ${i.keywords ?? ''}`.toLowerCase().includes(s))
  }, [items, q])

  // Reset the search whenever the popover opens or closes (in the handler, not an effect).
  const changeOpen = (next: boolean) => {
    setOpen(next)
    setQ('')
    setActive(0)
  }
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [active])

  const isSelected = (v: V) => (props.multiple ? props.value.includes(v) : props.value === v)

  const choose = (v: V) => {
    if (props.multiple) {
      props.onChange(props.value.includes(v) ? props.value.filter((x) => x !== v) : [...props.value, v])
    } else {
      props.onChange(v)
      changeOpen(false)
    }
  }

  return (
    <Popover open={open} onOpenChange={changeOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent align={align} className="p-0" style={{ width }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2 border-b border-line px-2.5">
          <Search className="size-3.5 text-fg-3" />
          <input
            autoFocus
            value={q}
            onChange={(e) => { setQ(e.target.value); setActive(0) }}
            placeholder={placeholder}
            className="h-9 w-full bg-transparent text-[13px] text-fg outline-none placeholder:text-fg-3"
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(filtered.length - 1, a + 1)) }
              else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)) }
              else if (e.key === 'Enter' && filtered[active]) { e.preventDefault(); choose(filtered[active].value) }
            }}
          />
        </div>
        <div ref={listRef} className="max-h-64 overflow-y-auto p-1" role="listbox" aria-multiselectable={props.multiple || undefined}>
          {filtered.length === 0 && <div className="px-2 py-6 text-center text-xs text-fg-3">{emptyText}</div>}
          {filtered.map((item, idx) => (
            <button
              key={item.value}
              type="button"
              role="option"
              aria-selected={isSelected(item.value)}
              data-index={idx}
              onMouseMove={() => setActive(idx)}
              onClick={() => choose(item.value)}
              className={cn(
                'flex h-8 w-full cursor-default items-center gap-2 rounded-md px-2 text-left text-[13px] text-fg transition-colors',
                idx === active && 'bg-subtle',
              )}
            >
              {props.multiple && (
                <span className={cn('flex size-3.5 shrink-0 items-center justify-center rounded-[3px] border border-line-strong transition-colors', isSelected(item.value) && 'border-primary bg-primary text-white')}>
                  {isSelected(item.value) && <Check className="size-2.5" strokeWidth={3.5} />}
                </span>
              )}
              {item.icon && <span className="flex shrink-0 items-center">{item.icon}</span>}
              <span className="min-w-0 flex-1 truncate">{item.label}</span>
              {item.hint && <span className="shrink-0 text-[11px] text-fg-3">{item.hint}</span>}
              {!props.multiple && isSelected(item.value) && <Check className="size-3.5 shrink-0 text-primary" />}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  )
}

/** Compact "chip" trigger used for issue properties in dialogs and detail panes. */
export function PropertyChip({ icon, label, muted, className, ...props }: { icon?: ReactNode; label: ReactNode; muted?: boolean; className?: string } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={cn(
        'inline-flex h-7 max-w-[200px] items-center gap-1.5 rounded-md border border-line bg-surface px-2 text-[12.5px] font-medium text-fg shadow-app-xs transition-colors',
        'hover:border-line-strong hover:bg-subtle data-[state=open]:border-line-strong data-[state=open]:bg-subtle',
        muted && 'text-fg-3',
        className,
      )}
      {...props}
    >
      {icon && <span className="flex shrink-0 items-center">{icon}</span>}
      <span className="truncate">{label}</span>
    </button>
  )
}
