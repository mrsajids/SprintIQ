/* eslint-disable react-refresh/only-export-components */
// @-mentions in comments. Stored as `@[Name](userId)` (the API notifies those users);
// shown and typed as `@Name`.
import { forwardRef, useImperativeHandle, useMemo, useRef, useState, type KeyboardEvent, type TextareaHTMLAttributes } from 'react'
import { cn } from '@/lib/utils'
import { Avatar } from '@/design/ui'

export interface MentionPerson { id: string; name: string; avatarColor?: string | null; email?: string }

const TOKEN = /@\[([^\]\n]{1,80})\]\(([a-z0-9]{10,40})\)/g
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Stored body → what the textarea shows, plus the people already mentioned. */
export function toEditable(body: string) {
  const picked = new Map<string, string>()
  const text = body.replace(TOKEN, (_m, name: string, id: string) => {
    picked.set(name, id)
    return `@${name}`
  })
  return { text, picked }
}

/** Textarea text → stored body: every `@Name` picked from the list becomes a token. */
export function toStored(text: string, picked: Map<string, string>) {
  let out = text
  // Longest names first, so "@Ana Lee" wins over "@Ana".
  for (const [name, id] of [...picked].sort((a, b) => b[0].length - a[0].length)) {
    out = out.replace(new RegExp(`@${escape(name)}(?![\\w-])`, 'g'), `@[${name}](${id})`)
  }
  return out
}

/** Renders a stored body with mentions highlighted. */
export function CommentText({ body, className }: { body: string; className?: string }) {
  const parts: (string | { name: string; id: string })[] = []
  let last = 0
  for (const m of body.matchAll(TOKEN)) {
    parts.push(body.slice(last, m.index), { name: m[1], id: m[2] })
    last = m.index! + m[0].length
  }
  parts.push(body.slice(last))
  return (
    <p className={className}>
      {parts.map((p, i) => (typeof p === 'string' ? p : <span key={i} className="rounded bg-primary-soft px-0.5 font-medium text-primary">@{p.name}</span>))}
    </p>
  )
}

export interface MentionTextareaHandle { picked: Map<string, string>; focus: () => void }

/**
 * A textarea that suggests people after "@". Arrow keys move, Enter or Tab picks, Esc closes.
 * The parent keeps the text; `picked` (via ref) maps inserted names to user ids.
 */
export const MentionTextarea = forwardRef<MentionTextareaHandle, Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange'> & {
  value: string
  onValueChange: (value: string) => void
  people: MentionPerson[]
  initialPicked?: Map<string, string>
  /** Where the suggestions open; 'above' for a composer at the bottom of a scrolling panel. */
  placement?: 'above' | 'below'
}>(function MentionTextarea({ value, onValueChange, people, initialPicked, placement = 'below', onKeyDown, className, ...rest }, ref) {
  const area = useRef<HTMLTextAreaElement>(null)
  const [picked] = useState(() => new Map(initialPicked))
  const [query, setQuery] = useState<{ start: number; text: string } | null>(null)
  const [active, setActive] = useState(0)
  useImperativeHandle(ref, () => ({ picked, focus: () => area.current?.focus() }), [picked])

  const matches = useMemo(() => {
    if (!query) return []
    const q = query.text.toLowerCase()
    return people.filter((p) => p.name.toLowerCase().includes(q) || p.email?.toLowerCase().startsWith(q)).slice(0, 6)
  }, [people, query])

  // "@" at the start or after a space, followed by up to 30 non-space characters, right before the caret.
  const detect = (text: string, caret: number) => {
    const m = /(^|\s)@([^\s@]{0,30})$/.exec(text.slice(0, caret))
    setQuery(m ? { start: caret - m[2].length - 1, text: m[2] } : null)
    setActive(0)
  }

  const pick = (p: MentionPerson) => {
    if (!query) return
    const caret = area.current?.selectionStart ?? value.length
    const insert = `@${p.name} `
    const next = value.slice(0, query.start) + insert + value.slice(caret)
    picked.set(p.name, p.id)
    onValueChange(next)
    setQuery(null)
    requestAnimationFrame(() => {
      const at = query.start + insert.length
      area.current?.setSelectionRange(at, at)
      area.current?.focus()
    })
  }

  const keyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (query && matches.length) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        setActive((i) => (i + (e.key === 'ArrowDown' ? 1 : matches.length - 1)) % matches.length)
        return
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault()
        pick(matches[active])
        return
      }
      if (e.key === 'Escape') {
        e.stopPropagation()
        setQuery(null)
        return
      }
    }
    onKeyDown?.(e)
  }

  return (
    <div className="relative">
      <textarea
        ref={area}
        value={value}
        onChange={(e) => { onValueChange(e.target.value); detect(e.target.value, e.target.selectionStart) }}
        onKeyDown={keyDown}
        onBlur={() => setTimeout(() => setQuery(null), 120)}
        aria-autocomplete="list"
        aria-expanded={!!query && matches.length > 0}
        className={className}
        {...rest}
      />
      {query && matches.length > 0 && (
        <ul role="listbox" aria-label="Mention someone" className={cn('absolute left-2 z-50 w-64', placement === 'above' ? 'bottom-full mb-1' : 'top-full mt-1', ' overflow-hidden rounded-lg border border-line bg-surface py-1 shadow-app-lg')}>
          {matches.map((p, i) => (
            <li key={p.id} role="option" aria-selected={i === active}>
              <button
                type="button"
                onMouseDown={(e) => { e.preventDefault(); pick(p) }}
                onMouseEnter={() => setActive(i)}
                className={cn('flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-[13px]', i === active && 'bg-subtle')}
              >
                <Avatar member={p} size="sm" />
                <span className="truncate">{p.name}</span>
                {p.email && <span className="ml-auto truncate text-[11px] text-fg-3">{p.email}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
})
