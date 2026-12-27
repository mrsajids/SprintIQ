import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { ApiError } from '@/api'
import { useCreateProject } from '@/features/projects'
import { Button, Dialog, DialogContent, DialogFooter, Field, Input, PROJECT_ICONS, ProjectIcon, Textarea } from '@/design/ui'

const COLORS = ['#6366f1', '#10b981', '#f59e0b', '#a855f7', '#06b6d4', '#ec4899', '#ef4444', '#64748b']
type Method = 'SCRUM' | 'KANBAN'

/** Same rule as the API's key generator, so the preview matches what you get. */
const autoKey = (name: string) => {
  const words = name.replace(/[^a-zA-Z0-9 ]/g, ' ').split(' ').filter(Boolean)
  const key = words.length > 1 ? words.map((w) => w[0]).join('') : (words[0] ?? '').slice(0, 3)
  return key.toUpperCase().replace(/^[^A-Z]+/, '').slice(0, 4)
}

function NewProjectForm({ workspaceId, onDone }: { workspaceId: string; onDone: () => void }) {
  const navigate = useNavigate()
  const create = useCreateProject()
  const [name, setName] = useState('')
  const [key, setKey] = useState('')
  const [description, setDescription] = useState('')
  const [color, setColor] = useState(COLORS[0])
  const [icon, setIcon] = useState('rocket')
  const [method, setMethod] = useState<Method>('SCRUM')
  const finalKey = key || autoKey(name)
  const keyValid = !key || /^[A-Z][A-Z0-9]{1,9}$/.test(key)

  const submit = () => {
    if (!name.trim() || !keyValid) return
    create.mutate(
      { workspaceId, name: name.trim(), key: /^[A-Z][A-Z0-9]{1,9}$/.test(finalKey) ? finalKey : undefined, description: description || null, color, icon, method },
      {
        onSuccess: (p) => {
          toast.success(`Project ${p.name} created`, { description: `Issues will be ${p.key}-1, ${p.key}-2, …` })
          onDone()
          navigate(`/p/${p.key}/board`)
        },
        onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Could not create the project'),
      },
    )
  }

  return (
    <DialogContent title="Create project" description="Projects group issues, sprints and timelines for one team or product.">
      <form className="contents" onSubmit={(e) => { e.preventDefault(); submit() }}>
        <div className="grid gap-4 px-5 py-4">
          <div className="flex items-center gap-3 rounded-lg border border-line bg-canvas p-3">
            <ProjectIcon icon={icon} color={color} size="xl" />
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold">{name || 'Untitled project'}</div>
              <div className="font-mono text-xs text-fg-3">{finalKey || 'KEY'}-1</div>
            </div>
          </div>
          <div className="grid grid-cols-[1fr_120px] gap-3">
            <Field label="Name"><Input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Customer Portal" /></Field>
            <Field label="Key" hint={keyValid ? undefined : '2-10 letters/digits, starts with a letter'}>
              <Input value={finalKey} onChange={(e) => setKey(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10))} className="font-mono uppercase" />
            </Field>
          </div>
          <Field label="Template">
            <div className="grid grid-cols-2 gap-2">
              {(['SCRUM', 'KANBAN'] as const).map((m) => (
                <button key={m} type="button" onClick={() => setMethod(m)}
                  className={cn('rounded-lg border p-3 text-left transition-all', method === m ? 'border-primary bg-primary-soft ring-1 ring-primary' : 'border-line hover:border-line-strong')}>
                  <div className="text-[13px] font-semibold">{m === 'SCRUM' ? 'Scrum' : 'Kanban'}</div>
                  <div className="mt-0.5 text-xs text-fg-2">{m === 'SCRUM' ? 'Sprints, backlog, velocity' : 'Continuous flow, WIP limits'}</div>
                </button>
              ))}
            </div>
          </Field>
          <Field label="Appearance">
            <div className="flex flex-wrap items-center gap-1.5">
              {COLORS.map((c) => (
                <button key={c} type="button" onClick={() => setColor(c)} aria-label={c}
                  className={cn('size-6 rounded-full transition-transform hover:scale-110', color === c && 'ring-2 ring-fg ring-offset-2 ring-offset-raised')} style={{ background: c }} />
              ))}
              <span className="mx-1 h-5 w-px bg-line" />
              {Object.keys(PROJECT_ICONS).map((ic) => (
                <button key={ic} type="button" onClick={() => setIcon(ic)} aria-label={ic} className={cn('rounded-md p-0.5 transition-colors', icon === ic && 'bg-subtle ring-1 ring-line-strong')}>
                  <ProjectIcon icon={ic} color={color} size="sm" />
                </button>
              ))}
            </div>
          </Field>
          <Field label="Description">
            <Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What is this project about?" />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onDone}>Cancel</Button>
          <Button variant="primary" type="submit" disabled={!name.trim() || !keyValid || create.isPending}>
            {create.isPending ? 'Creating…' : 'Create project'}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}

/** The form mounts on open, so every opening starts blank. */
export function NewProjectDialog({ open, onOpenChange, workspaceId }: { open: boolean; onOpenChange: (open: boolean) => void; workspaceId: string }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && <NewProjectForm workspaceId={workspaceId} onDone={() => onOpenChange(false)} />}
    </Dialog>
  )
}
