import { useMemo, useState, type ReactNode } from 'react'
import { ChevronDown, ListFilter, Search, X } from 'lucide-react'
import { useStore } from '@/store/store'
import type { IssueType, Priority } from '@/mock/types'
import { cn } from '@/lib/utils'
import {
  Avatar, Button, Card, Input, IssueTypeIcon, Menu, MenuCheckboxItem, MenuContent, MenuLabel, MenuSeparator, MenuTrigger, PriorityIcon, PRIORITY_META,
  ProjectIcon, StatusIcon, Tabs, TabsList, TabsTrigger, TYPE_META,
} from '@/design/ui'
import { IssueRow, Page } from './common'
import { useUi } from '@/store/ui'
import { IssueSplitPane } from '@/shell/IssueDetail'

export function Issues() {
  const { db, lk, me } = useStore()
  const { issueView } = useUi()
  const split = issueView === 'split'
  const [type, setType] = useState<'all' | IssueType>('all')
  const [q, setQ] = useState('')
  const [projects, setProjects] = useState<string[]>([])
  const [priorities, setPriorities] = useState<Priority[]>([])
  const [mineOnly, setMineOnly] = useState(false)
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({ 's-canceled': true, 's-done': true })

  const filtered = useMemo(() => db.issues.filter((i) =>
    (type === 'all' || i.type === type) &&
    (!projects.length || projects.includes(i.projectId)) &&
    (!priorities.length || priorities.includes(i.priority)) &&
    (!mineOnly || i.assigneeId === me.id) &&
    (!q || `${i.key} ${i.title}`.toLowerCase().includes(q.toLowerCase())),
  ), [db.issues, type, projects, priorities, mineOnly, q, me.id])

  const groups = db.workflow.statuses.map((s) => ({ status: s, items: filtered.filter((i) => i.statusId === s.id).sort((a, b) => PRIORITY_META[a.priority].order - PRIORITY_META[b.priority].order) }))
  const count = (t: 'all' | IssueType) => db.issues.filter((i) => t === 'all' || i.type === t).length
  const activeFilters = projects.length + priorities.length + (mineOnly ? 1 : 0)

  return (
    <Page
      title="Issues"
      description="Tasks, bugs, stories, epics and subtasks across all projects"
      toolbar={
        <>
          <Tabs value={type} onValueChange={(v) => setType(v as 'all' | IssueType)}>
            <TabsList className="flex-wrap">
              <TabsTrigger value="all">All <span className="text-fg-3 tabular">{count('all')}</span></TabsTrigger>
              {(['epic', 'story', 'task', 'bug', 'subtask'] as IssueType[]).map((t) => (
                <TabsTrigger key={t} value={t}><IssueTypeIcon type={t} size={13} />{t === 'story' ? 'Stories' : `${TYPE_META[t].label}s`} <span className="text-fg-3 tabular">{count(t)}</span></TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          <div className="ml-auto flex items-center gap-2">
            <div className="w-56"><Input icon={<Search />} placeholder="Search key or title…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
            <Menu>
              <MenuTrigger asChild>
                <Button><ListFilter />Filter{activeFilters > 0 && <span className="rounded-full bg-primary px-1.5 text-[10px] text-white">{activeFilters}</span>}</Button>
              </MenuTrigger>
              <MenuContent align="end" className="w-56">
                <MenuCheckboxItem checked={mineOnly} onCheckedChange={(v) => setMineOnly(!!v)} onSelect={(e) => e.preventDefault()}>
                  <Avatar member={me} size="xs" />Assigned to me
                </MenuCheckboxItem>
                <MenuSeparator />
                <MenuLabel>Project</MenuLabel>
                {db.projects.map((p) => (
                  <MenuCheckboxItem key={p.id} checked={projects.includes(p.id)} onSelect={(e) => e.preventDefault()}
                    onCheckedChange={(v) => setProjects((s) => (v ? [...s, p.id] : s.filter((x) => x !== p.id)))}>
                    <ProjectIcon icon={p.icon} color={p.color} size="xs" />{p.name}
                  </MenuCheckboxItem>
                ))}
                <MenuSeparator />
                <MenuLabel>Priority</MenuLabel>
                {(Object.keys(PRIORITY_META) as Priority[]).map((p) => (
                  <MenuCheckboxItem key={p} checked={priorities.includes(p)} onSelect={(e) => e.preventDefault()}
                    onCheckedChange={(v) => setPriorities((s) => (v ? [...s, p] : s.filter((x) => x !== p)))}>
                    <PriorityIcon priority={p} />{PRIORITY_META[p].label}
                  </MenuCheckboxItem>
                ))}
              </MenuContent>
            </Menu>
          </div>
          {activeFilters > 0 && (
            <div className="flex w-full flex-wrap items-center gap-1.5 animate-fade-in">
              {mineOnly && <FilterPill onClear={() => setMineOnly(false)}>Assignee: me</FilterPill>}
              {projects.map((id) => <FilterPill key={id} onClear={() => setProjects((s) => s.filter((x) => x !== id))}>Project: {lk.project.get(id)?.key}</FilterPill>)}
              {priorities.map((p) => <FilterPill key={p} onClear={() => setPriorities((s) => s.filter((x) => x !== p))}>Priority: {PRIORITY_META[p].label}</FilterPill>)}
              <Button variant="link" size="xs" onClick={() => { setProjects([]); setPriorities([]); setMineOnly(false) }}>Clear all</Button>
            </div>
          )}
        </>
      }
    >
      <div className="flex items-start gap-4">
      <Card className="min-w-0 flex-1 overflow-hidden">
        {groups.filter((g) => g.items.length).map((g) => (
          <div key={g.status.id}>
            <button
              onClick={() => setCollapsed((c) => ({ ...c, [g.status.id]: !c[g.status.id] }))}
              className="sticky top-0 z-10 flex h-9 w-full items-center gap-2 border-b border-line bg-subtle/80 px-3 text-[12.5px] font-medium backdrop-blur"
            >
              <ChevronDown className={cn('size-3.5 text-fg-3 transition-transform', collapsed[g.status.id] && '-rotate-90')} />
              <StatusIcon category={g.status.category} />
              {g.status.name}
              <span className="text-fg-3 tabular">{g.items.length}</span>
            </button>
            {!collapsed[g.status.id] && g.items.map((i) => <IssueRow key={i.id} issue={i} showStatus={false} />)}
          </div>
        ))}
        {filtered.length === 0 && <div className="py-16 text-center text-[13px] text-fg-3">No issues match these filters.</div>}
      </Card>
      {split && <IssueSplitPane />}
      </div>
    </Page>
  )
}

function FilterPill({ children, onClear }: { children: ReactNode; onClear: () => void }) {
  return (
    <span className="inline-flex h-6 items-center gap-1 rounded-md border border-line bg-surface pl-2 pr-1 text-xs text-fg-2 shadow-xs">
      {children}
      <button onClick={onClear} className="rounded p-0.5 hover:bg-subtle hover:text-fg" aria-label="Remove filter"><X className="size-3" /></button>
    </span>
  )
}
