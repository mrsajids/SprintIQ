import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarDays, LayoutGrid, List, Plus, Search, Star } from 'lucide-react'
import { toast } from 'sonner'
import { useStore } from '@/store/store'
import { activeSprint, projectProgress } from '@/store/selectors'
import { cn, formatDate } from '@/lib/utils'
import {
  Avatar, AvatarStack, Button, Card, Dialog, DialogContent, DialogFooter, Field, Input, Progress, PROJECT_ICONS, ProjectIcon, Tabs, TabsList, TabsTrigger, Textarea,
} from '@/design/ui'
import { HealthBadge, Page } from './common'

const COLORS = ['#6366f1', '#10b981', '#f59e0b', '#a855f7', '#06b6d4', '#ec4899', '#ef4444', '#64748b']

function NewProjectDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { mutate, db } = useStore()
  const [name, setName] = useState('')
  const [key, setKey] = useState('')
  const [color, setColor] = useState(COLORS[0])
  const [icon, setIcon] = useState('rocket')
  const [method, setMethod] = useState<'scrum' | 'kanban'>('scrum')
  const autoKey = name.replace(/[^a-zA-Z ]/g, '').split(' ').filter(Boolean).map((w) => w[0]).join('').slice(0, 4).toUpperCase() || name.slice(0, 3).toUpperCase()
  const finalKey = key || autoKey

  const create = () => {
    const now = new Date()
    mutate((d) => ({
      ...d,
      projects: [...d.projects, {
        id: `p-${Date.now()}`, key: finalKey, name, description: 'New project created in the prototype.', color, icon, leadId: d.currentUserId,
        memberIds: [d.currentUserId], health: 'on-track', method, category: 'Product', startDate: now.toISOString(),
        targetDate: new Date(+now + 90 * 86_400_000).toISOString(), createdAt: now.toISOString(), favorite: false, memberRoles: {},
      }],
    }))
    toast.success(`Project ${name} created`, { description: `Key ${finalKey} · ${method === 'scrum' ? 'Scrum' : 'Kanban'}` })
    setName(''); setKey('')
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Create project" description="Projects group issues, sprints and timelines for one team or product.">
        <div className="grid gap-4 px-5 py-4">
          <div className="flex items-center gap-3 rounded-lg border border-line bg-canvas p-3">
            <ProjectIcon icon={icon} color={color} size="xl" />
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold">{name || 'Untitled project'}</div>
              <div className="font-mono text-xs text-fg-3">{finalKey || 'KEY'}-1</div>
            </div>
          </div>
          <div className="grid grid-cols-[1fr_110px] gap-3">
            <Field label="Name"><Input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Customer Portal" /></Field>
            <Field label="Key"><Input value={finalKey} onChange={(e) => setKey(e.target.value.toUpperCase().slice(0, 5))} className="font-mono uppercase" /></Field>
          </div>
          <Field label="Template">
            <div className="grid grid-cols-2 gap-2">
              {(['scrum', 'kanban'] as const).map((m) => (
                <button key={m} type="button" onClick={() => setMethod(m)}
                  className={cn('rounded-lg border p-3 text-left transition-all', method === m ? 'border-primary bg-primary-soft ring-1 ring-primary' : 'border-line hover:border-line-strong')}>
                  <div className="text-[13px] font-semibold capitalize">{m}</div>
                  <div className="mt-0.5 text-xs text-fg-2">{m === 'scrum' ? 'Sprints, backlog, velocity' : 'Continuous flow, WIP limits'}</div>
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
              {Object.keys(PROJECT_ICONS).slice(6).map((ic) => (
                <button key={ic} type="button" onClick={() => setIcon(ic)} className={cn('rounded-md p-0.5 transition-colors', icon === ic && 'bg-subtle ring-1 ring-line-strong')}>
                  <ProjectIcon icon={ic} color={color} size="sm" />
                </button>
              ))}
            </div>
          </Field>
          <Field label="Description"><Textarea rows={2} placeholder="What is this project about?" /></Field>
        </div>
        <DialogFooter>
          <span className="mr-auto text-xs text-fg-3">{db.projects.length} projects in workspace</span>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="primary" disabled={!name.trim()} onClick={create}>Create project</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function Projects() {
  const { db, lk, mutate } = useStore()
  const [view, setView] = useState('grid')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const projects = db.projects.filter((p) => p.name.toLowerCase().includes(q.toLowerCase()))
  const toggleFav = (id: string) => mutate((d) => ({ ...d, projects: d.projects.map((p) => (p.id === id ? { ...p, favorite: !p.favorite } : p)) }))

  return (
    <Page
      title="Projects"
      description={`${db.projects.length} projects · ${db.projects.filter((p) => p.health === 'on-track').length} on track`}
      actions={<Button variant="primary" onClick={() => setOpen(true)}><Plus />New project</Button>}
      toolbar={
        <>
          <div className="w-64"><Input icon={<Search />} placeholder="Filter projects…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <Tabs value={view} onValueChange={setView} className="ml-auto">
            <TabsList>
              <TabsTrigger value="grid"><LayoutGrid />Grid</TabsTrigger>
              <TabsTrigger value="list"><List />List</TabsTrigger>
            </TabsList>
          </Tabs>
        </>
      }
    >
      {view === 'grid' ? (
        <div className="stagger grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {projects.map((p) => {
            const prog = projectProgress(db, p.id)
            const sprint = activeSprint(db, p.id)
            return (
              <Card key={p.id} interactive className="group relative flex flex-col p-4">
                <div className="flex items-start gap-3">
                  <ProjectIcon icon={p.icon} color={p.color} size="xl" />
                  <div className="min-w-0 flex-1">
                    <Link to={`/p/${p.key}/board`} className="block truncate text-[14px] font-semibold after:absolute after:inset-0">{p.name}</Link>
                    <div className="mt-0.5 flex items-center gap-2 text-xs text-fg-3">
                      <span className="font-mono">{p.key}</span>·<span>{p.category}</span>·<span className="capitalize">{p.method}</span>
                    </div>
                  </div>
                  <button onClick={() => toggleFav(p.id)} className="relative z-10 rounded p-1 text-fg-3 transition-colors hover:text-warning" aria-label="Favorite">
                    <Star className={cn('size-4', p.favorite && 'fill-warning text-warning')} />
                  </button>
                </div>
                <p className="mt-3 line-clamp-2 text-[13px] text-fg-2">{p.description}</p>
                <div className="mt-4">
                  <div className="mb-1.5 flex justify-between text-xs"><span className="text-fg-2">{sprint ? sprint.name : 'No active sprint'}</span><span className="font-medium tabular">{Math.round(prog.pct * 100)}%</span></div>
                  <Progress value={prog.pct} color={p.color} />
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
                  <HealthBadge health={p.health} />
                  <span className="flex items-center gap-1 text-xs text-fg-3"><CalendarDays className="size-3.5" />{formatDate(p.targetDate)}</span>
                  <AvatarStack members={p.memberIds.map((id) => lk.member.get(id)!)} size="sm" max={4} />
                </div>
              </Card>
            )
          })}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <div className="grid grid-cols-[minmax(0,2fr)_110px_minmax(0,1fr)_120px_100px] gap-4 border-b border-line bg-subtle/50 px-4 py-2 text-[11px] font-medium uppercase tracking-wider text-fg-3 max-md:hidden">
            <span>Project</span><span>Health</span><span>Progress</span><span>Lead</span><span>Target</span>
          </div>
          {projects.map((p) => {
            const prog = projectProgress(db, p.id)
            const lead = lk.member.get(p.leadId)
            return (
              <Link key={p.id} to={`/p/${p.key}/board`} className="grid grid-cols-[minmax(0,2fr)_110px_minmax(0,1fr)_120px_100px] items-center gap-4 border-b border-line px-4 py-3 text-[13px] transition-colors last:border-0 hover:bg-subtle/60 max-md:grid-cols-1">
                <span className="flex min-w-0 items-center gap-2.5"><ProjectIcon icon={p.icon} color={p.color} /><span className="truncate font-medium">{p.name}</span><span className="font-mono text-xs text-fg-3">{p.key}</span></span>
                <HealthBadge health={p.health} />
                <span className="flex items-center gap-2"><Progress value={prog.pct} color={p.color} /><span className="w-9 text-right text-xs tabular text-fg-2">{Math.round(prog.pct * 100)}%</span></span>
                <span className="flex items-center gap-2 truncate"><Avatar member={lead} size="sm" />{lead?.name.split(' ')[0]}</span>
                <span className="text-fg-2">{formatDate(p.targetDate)}</span>
              </Link>
            )
          })}
        </Card>
      )}
      <NewProjectDialog open={open} onOpenChange={setOpen} />
    </Page>
  )
}
