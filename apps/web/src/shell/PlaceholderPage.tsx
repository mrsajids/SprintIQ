import { Link, useParams } from 'react-router-dom'
import { CircleDot, SearchX } from 'lucide-react'
import { Badge, Button, EmptyState } from '@/design/ui'
import { ALL_NAV } from './nav'
import { useShell } from './shell-context'

/** Stand-in for screens later phases build; shows what goes here and when. */
export function PlaceholderPage({ id }: { id: string }) {
  const { key } = useParams()
  const { projects } = useShell()
  const entry = ALL_NAV.find((n) => n.id === id)
  const project = key ? projects.find((p) => p.key === key) : undefined

  if (key && !project)
    return <EmptyState className="h-full" icon={<SearchX />} title="Project not found" description={`No project with key “${key}” in this workspace.`} />

  const Icon = entry?.icon ?? CircleDot
  return (
    <div className="mx-auto max-w-5xl px-6 py-8">
      <div className="flex items-center gap-3">
        <h1 className="text-xl font-semibold tracking-tight text-fg">{entry?.label ?? 'Issue'}</h1>
        <Badge>Phase {entry?.phase ?? 3}</Badge>
      </div>
      <p className="mt-1 text-[13px] text-fg-2">{entry?.description ?? 'Issue detail, comments and history.'}</p>
      <div className="mt-6 rounded-xl border border-dashed border-line bg-surface">
        <EmptyState
          icon={<Icon />}
          title="Coming soon"
          description={`This screen is built in Phase ${entry?.phase ?? 3}. The navigation, theme and workspace switching around it already work.`}
          action={
            project && id === 'board' ? (
              <Button asChild variant="secondary" size="sm"><Link to={`/projects/${project.id}`}>Open the current board</Link></Button>
            ) : undefined
          }
        />
      </div>
    </div>
  )
}
