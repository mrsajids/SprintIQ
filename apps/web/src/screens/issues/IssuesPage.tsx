import { useMemo, useState, type ReactNode } from 'react'
import { ChevronDown, CircleDot, ListFilter, Plus, Search, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useDebounce } from '@/hooks/useDebounce'
import { useAuth } from '@/features/auth'
import { useWorkspaceConfig } from '@/features/app-config'
import { useIssues, type Issue, type IssueFilters } from '@/features/issues'
import {
  Avatar, Button, Card, EmptyState, Input, IssueTypeIcon, Menu, MenuCheckboxItem, MenuContent, MenuLabel, MenuSeparator, MenuTrigger,
  PriorityIcon, ProjectIcon, Skeleton, StatusIcon, Tabs, TabsList, TabsTrigger,
} from '@/design/ui'
import { useShell } from '@/shell/shell-context'
import { IssueSplitPane } from '@/shell/issue/IssueDetail'
import { IssueRow, Page } from '../common'

const toggle = (list: string[], id: string, on: boolean) => (on ? [...list, id] : list.filter((x) => x !== id))

function FilterPill({ children, onClear }: { children: ReactNode; onClear: () => void }) {
  return (
    <span className="inline-flex h-6 items-center gap-1 rounded-md border border-line bg-surface pl-2 pr-1 text-xs text-fg-2 shadow-app-xs">
      {children}
      <button onClick={onClear} className="rounded p-0.5 hover:bg-subtle hover:text-fg" aria-label="Remove filter"><X className="size-3" /></button>
    </span>
  )
}

export function IssuesPage() {
  const { user } = useAuth()
  const { workspace, projects, prefs, openNewIssue, openIssue, openIssueKey, can } = useShell()
  const canCreate = projects.some((p) => can('issue.create', p.id))
  const split = prefs?.issueView === 'SPLIT'
  const { data: config } = useWorkspaceConfig(workspace?.id)

  const [typeId, setTypeId] = useState('all')
  const [q, setQ] = useState('')
  const [projectIds, setProjectIds] = useState<string[]>([])
  const [priorityIds, setPriorityIds] = useState<string[]>([])
  const [mineOnly, setMineOnly] = useState(false)
  const [toggled, setToggled] = useState<Record<string, boolean>>({})
  const search = useDebounce(q.trim(), 250)

  const filters: IssueFilters = {
    typeId: typeId === 'all' ? undefined : [typeId],
    projectId: projectIds,
    priorityId: priorityIds,
    assigneeId: mineOnly ? ['me'] : undefined,
    q: search || undefined,
  }
  const query = useIssues(workspace?.id, filters)
  const issues = useMemo(() => query.data?.pages.flatMap((p) => p.items) ?? [], [query.data])
  const total = query.data?.pages[0]?.total ?? 0

  // One group per workflow status, in workflow order; statuses of every workflow in the workspace.
  const statuses = useMemo(() => config?.workflows.flatMap((w) => w.statuses) ?? [], [config])
  const groups = statuses
    .map((s) => ({ status: s, items: issues.filter((i) => i.statusId === s.id) }))
    .filter((g) => g.items.length)
  const isCollapsed = (id: string, category: string) => toggled[id] ?? (category === 'DONE' || category === 'CANCELED')

  const activeFilters = projectIds.length + priorityIds.length + (mineOnly ? 1 : 0)
  const clearAll = () => { setProjectIds([]); setPriorityIds([]); setMineOnly(false) }
  const open = (issue: Issue) => openIssue(issue.key)
  const priorityName = (id: string) => (id === 'none' ? 'None' : config?.priorities.find((p) => p.id === id)?.name)

  return (
    <Page
      title="Issues"
      description={query.isLoading ? 'Loading…' : `${total} issue${total === 1 ? '' : 's'}${activeFilters || search || typeId !== 'all' ? ' match' : ' across all projects'}`}
      actions={canCreate && <Button variant="primary" onClick={() => openNewIssue()}><Plus />New issue</Button>}
      toolbar={
        <>
          <Tabs value={typeId} onValueChange={setTypeId}>
            <TabsList className="flex-wrap">
              <TabsTrigger value="all">All</TabsTrigger>
              {config?.issueTypes.map((t) => (
                <TabsTrigger key={t.id} value={t.id}><IssueTypeIcon type={t} size={13} />{t.name}</TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          <div className="ml-auto flex items-center gap-2">
            <div className="w-56"><Input icon={<Search />} placeholder="Search key or title…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
            <Menu>
              <MenuTrigger asChild>
                <Button><ListFilter />Filter{activeFilters > 0 && <span className="rounded-full bg-primary px-1.5 text-[10px] text-white">{activeFilters}</span>}</Button>
              </MenuTrigger>
              <MenuContent align="end" className="max-h-[70vh] w-60 overflow-y-auto">
                <MenuCheckboxItem checked={mineOnly} onCheckedChange={(v) => setMineOnly(!!v)} onSelect={(e) => e.preventDefault()}>
                  {user && <Avatar member={user} size="xs" />}Assigned to me
                </MenuCheckboxItem>
                <MenuSeparator />
                <MenuLabel>Project</MenuLabel>
                {projects.map((p) => (
                  <MenuCheckboxItem key={p.id} checked={projectIds.includes(p.id)} onSelect={(e) => e.preventDefault()}
                    onCheckedChange={(v) => setProjectIds((s) => toggle(s, p.id, !!v))}>
                    <ProjectIcon icon={p.icon} color={p.color} size="xs" />{p.name}
                  </MenuCheckboxItem>
                ))}
                <MenuSeparator />
                <MenuLabel>Priority</MenuLabel>
                {[...(config?.priorities ?? []), { id: 'none', name: 'No priority', color: '', icon: null }].map((p) => (
                  <MenuCheckboxItem key={p.id} checked={priorityIds.includes(p.id)} onSelect={(e) => e.preventDefault()}
                    onCheckedChange={(v) => setPriorityIds((s) => toggle(s, p.id, !!v))}>
                    <PriorityIcon priority={p.id === 'none' ? null : p} />{p.name}
                  </MenuCheckboxItem>
                ))}
              </MenuContent>
            </Menu>
          </div>
          {activeFilters > 0 && (
            <div className="flex w-full flex-wrap items-center gap-1.5 animate-fade-in">
              {mineOnly && <FilterPill onClear={() => setMineOnly(false)}>Assignee: me</FilterPill>}
              {projectIds.map((id) => <FilterPill key={id} onClear={() => setProjectIds((s) => toggle(s, id, false))}>Project: {projects.find((p) => p.id === id)?.key}</FilterPill>)}
              {priorityIds.map((id) => <FilterPill key={id} onClear={() => setPriorityIds((s) => toggle(s, id, false))}>Priority: {priorityName(id)}</FilterPill>)}
              <Button variant="link" size="xs" onClick={clearAll}>Clear all</Button>
            </div>
          )}
        </>
      }
    >
      <div className="flex items-start gap-4">
      <div className="min-w-0 flex-1">
      <Card className={cn('overflow-hidden transition-opacity', query.isFetching && !query.isFetchingNextPage && 'opacity-70')}>
        {query.isLoading ? (
          <div className="space-y-2 p-3">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-7" />)}</div>
        ) : query.isError ? (
          <div className="py-16 text-center text-[13px] text-danger">Could not load issues. {query.error.message}</div>
        ) : issues.length === 0 ? (
          total === 0 && !activeFilters && !search && typeId === 'all' ? (
            <EmptyState
              icon={<CircleDot />}
              title="No issues yet"
              description="Create the first issue for one of your projects."
              action={canCreate ? <Button variant="primary" size="sm" onClick={() => openNewIssue()}><Plus />New issue</Button> : undefined}
            />
          ) : (
            <div className="py-16 text-center text-[13px] text-fg-3">No issues match these filters.</div>
          )
        ) : (
          groups.map((g) => {
            const collapsed = isCollapsed(g.status.id, g.status.category)
            return (
              <div key={g.status.id}>
                <div className="sticky top-0 z-10 flex h-9 items-center border-b border-line bg-subtle/80 pr-2 backdrop-blur">
                  <button
                    onClick={() => setToggled((c) => ({ ...c, [g.status.id]: !collapsed }))}
                    aria-expanded={!collapsed}
                    className="flex h-full flex-1 items-center gap-2 px-3 text-[12.5px] font-medium"
                  >
                    <ChevronDown className={cn('size-3.5 text-fg-3 transition-transform', collapsed && '-rotate-90')} />
                    <StatusIcon category={g.status.category} color={g.status.color} />
                    {g.status.name}
                    <span className="text-fg-3 tabular">{g.items.length}</span>
                  </button>
                  {canCreate && (
                    <Button variant="ghost" size="icon-sm" aria-label={`New issue in ${g.status.name}`}
                      onClick={() => openNewIssue({ statusId: g.status.id, projectId: projectIds[0] })}>
                      <Plus />
                    </Button>
                  )}
                </div>
                {!collapsed && g.items.map((i) => <IssueRow key={i.id} issue={i} onOpen={open} showStatus={false} active={i.key === openIssueKey} />)}
              </div>
            )
          })
        )}
      </Card>
      {query.hasNextPage && (
        <div className="mt-3 flex justify-center">
          <Button onClick={() => query.fetchNextPage()} disabled={query.isFetchingNextPage}>
            {query.isFetchingNextPage ? 'Loading…' : `Load more (${issues.length} of ${total})`}
          </Button>
        </div>
      )}
      </div>
      {split && <IssueSplitPane />}
      </div>
    </Page>
  )
}
