import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarDays, FolderKanban, LayoutGrid, List, Plus, Search, Star, Users } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useToggleFavorite, type ProjectSummary } from '@/features/projects'
import { Avatar, Button, Card, EmptyState, Input, Progress, ProjectIcon, Tabs, TabsList, TabsTrigger } from '@/design/ui'
import { useShell } from '@/shell/shell-context'
import { HealthBadge, Page, formatDate } from '../common'
import { NewProjectDialog } from './NewProjectDialog'

const progress = (p: ProjectSummary) => (p.issueCount ? p.doneCount / p.issueCount : 0)

function FavoriteButton({ project, workspaceId }: { project: ProjectSummary; workspaceId: string }) {
  const toggle = useToggleFavorite(workspaceId)
  return (
    <button
      onClick={(e) => {
        e.preventDefault()
        toggle.mutate({ id: project.id, favorite: !project.isFavorite })
      }}
      className="relative z-10 rounded p-1 text-fg-3 transition-colors hover:text-warning"
      aria-label={project.isFavorite ? 'Remove from favourites' : 'Add to favourites'}
      aria-pressed={project.isFavorite}
    >
      <Star className={cn('size-4', project.isFavorite && 'fill-warning text-warning')} />
    </button>
  )
}

function ProjectCard({ p, workspaceId }: { p: ProjectSummary; workspaceId: string }) {
  const pct = progress(p)
  return (
    <Card interactive className="group relative flex flex-col p-4">
      <div className="flex items-start gap-3">
        <ProjectIcon icon={p.icon} color={p.color} size="xl" />
        <div className="min-w-0 flex-1">
          <Link to={`/p/${p.key}/board`} className="block truncate text-[14px] font-semibold after:absolute after:inset-0">{p.name}</Link>
          <div className="mt-0.5 flex items-center gap-2 text-xs text-fg-3">
            <span className="font-mono">{p.key}</span>·<span>{p.method === 'SCRUM' ? 'Scrum' : 'Kanban'}</span>
          </div>
        </div>
        <FavoriteButton project={p} workspaceId={workspaceId} />
      </div>
      <p className="mt-3 line-clamp-2 min-h-[2lh] text-[13px] text-fg-2">{p.description || 'No description yet.'}</p>
      <div className="mt-4">
        <div className="mb-1.5 flex justify-between text-xs">
          <span className="text-fg-2">{p.doneCount} of {p.issueCount} issues done</span>
          <span className="font-medium tabular">{Math.round(pct * 100)}%</span>
        </div>
        <Progress value={pct} color={p.color} />
      </div>
      <div className="mt-4 flex items-center justify-between gap-2 border-t border-line pt-3">
        <HealthBadge health={p.health} />
        <span className="flex items-center gap-1 text-xs text-fg-3"><CalendarDays className="size-3.5" />{formatDate(p.targetDate)}</span>
        <span className="flex items-center gap-1.5 text-xs text-fg-3">
          <Users className="size-3.5" />{p.memberCount}
          {p.lead && <Avatar member={p.lead} size="sm" tooltip />}
        </span>
      </div>
    </Card>
  )
}

const ROW = 'grid grid-cols-[minmax(0,2fr)_110px_minmax(0,1fr)_140px_110px_32px] items-center gap-4'

export function ProjectsPage() {
  const { workspace, projects, can } = useShell()
  const [view, setView] = useState('grid')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  if (!workspace) return null

  const shown = projects
    .filter((p) => `${p.name} ${p.key}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => Number(b.isFavorite) - Number(a.isFavorite))
  const onTrack = projects.filter((p) => p.health === 'ON_TRACK').length

  return (
    <Page
      title="Projects"
      description={`${projects.length} project${projects.length === 1 ? '' : 's'} · ${onTrack} on track`}
      actions={can('project.create') && <Button variant="primary" onClick={() => setOpen(true)}><Plus />New project</Button>}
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
      {projects.length === 0 ? (
        <Card>
          <EmptyState
            icon={<FolderKanban />}
            title="No projects yet"
            description="Create a project to start tracking issues and sprints."
            action={can('project.create') && <Button variant="primary" size="sm" onClick={() => setOpen(true)}><Plus />New project</Button>}
          />
        </Card>
      ) : shown.length === 0 ? (
        <div className="py-16 text-center text-[13px] text-fg-3">No projects match “{q}”.</div>
      ) : view === 'grid' ? (
        <div className="stagger grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((p) => <ProjectCard key={p.id} p={p} workspaceId={workspace.id} />)}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <div className={cn(ROW, 'border-b border-line bg-subtle/50 px-4 py-2 text-[11px] font-medium uppercase tracking-wider text-fg-3 max-md:hidden')}>
            <span>Project</span><span>Health</span><span>Progress</span><span>Lead</span><span>Target</span><span />
          </div>
          {shown.map((p) => (
            <Link key={p.id} to={`/p/${p.key}/board`} className={cn(ROW, 'border-b border-line px-4 py-3 text-[13px] transition-colors last:border-0 hover:bg-subtle/60 max-md:grid-cols-1')}>
              <span className="flex min-w-0 items-center gap-2.5"><ProjectIcon icon={p.icon} color={p.color} /><span className="truncate font-medium">{p.name}</span><span className="font-mono text-xs text-fg-3">{p.key}</span></span>
              <HealthBadge health={p.health} />
              <span className="flex items-center gap-2"><Progress value={progress(p)} color={p.color} /><span className="w-9 text-right text-xs tabular text-fg-2">{Math.round(progress(p) * 100)}%</span></span>
              <span className="flex min-w-0 items-center gap-2 truncate">{p.lead ? <><Avatar member={p.lead} size="sm" />{p.lead.name}</> : <span className="text-fg-3">No lead</span>}</span>
              <span className="text-fg-2">{formatDate(p.targetDate)}</span>
              <FavoriteButton project={p} workspaceId={workspace.id} />
            </Link>
          ))}
        </Card>
      )}
      <NewProjectDialog open={open} onOpenChange={setOpen} workspaceId={workspace.id} />
    </Page>
  )
}
