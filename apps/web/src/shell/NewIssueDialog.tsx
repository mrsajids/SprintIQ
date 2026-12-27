import { useState } from 'react'
import { toast } from 'sonner'
import { Hash, Tag } from 'lucide-react'
import { ApiError } from '@/api'
import { useWorkspaceConfig } from '@/features/app-config'
import { useCreateIssue } from '@/features/issues'
import {
  Avatar, Button, Dialog, DialogContent, DialogFooter, IssueTypeIcon, Picker, PriorityIcon, ProjectIcon, PropertyChip, Spinner, StatusIcon, Switch,
} from '@/design/ui'
import { useShell, type NewIssueDefaults } from './shell-context'

const NONE = 'none'
const ESTIMATES = [NONE, '1', '2', '3', '5', '8', '13']

function NewIssueForm({ defaults }: { defaults: NewIssueDefaults }) {
  const { workspace, projects: allProjects, project: current, closeNewIssue, openIssue, can } = useShell()
  const projects = allProjects.filter((p) => can('issue.create', p.id))
  const { data: config } = useWorkspaceConfig(workspace?.id)
  const create = useCreateIssue(workspace?.id)

  const allowed = (id: string | undefined) => (id && projects.some((p) => p.id === id) ? id : undefined)
  const [projectId, setProjectId] = useState(allowed(defaults.projectId) ?? allowed(current?.id) ?? projects[0]?.id ?? '')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [typeId, setTypeId] = useState<string | null>(defaults.typeId ?? null)
  const [statusId, setStatusId] = useState<string | null>(defaults.statusId ?? null)
  const [priorityId, setPriorityId] = useState<string | null>(null)
  const [assigneeId, setAssigneeId] = useState(NONE)
  const [estimate, setEstimate] = useState(NONE)
  const [labelIds, setLabelIds] = useState<string[]>([])
  const [more, setMore] = useState(false)

  if (!config) {
    return (
      <DialogContent size="lg" title="New issue">
        <div className="flex h-40 items-center justify-center"><Spinner className="size-5 text-fg-3" /></div>
      </DialogContent>
    )
  }

  const project = projects.find((p) => p.id === projectId) ?? projects[0]
  const workflow = config.workflows.find((w) => w.id === project?.workflowId) ?? config.workflows[0]
  // Choices fall back to the configured defaults; a status from another project's workflow resets.
  const types = config.issueTypes.filter((t) => t.level !== 'SUBTASK')
  const type = types.find((t) => t.id === typeId) ?? types.find((t) => t.isDefault) ?? types[0]
  const status = workflow.statuses.find((s) => s.id === statusId) ?? workflow.statuses.find((s) => s.isInitial) ?? workflow.statuses[0]
  const priority = priorityId === NONE ? null : (config.priorities.find((p) => p.id === priorityId) ?? config.priorities.find((p) => p.isDefault) ?? null)
  const assignee = config.members.find((m) => m.id === assigneeId) ?? null
  const labels = config.labels.filter((l) => labelIds.includes(l.id))

  const submit = () => {
    if (!title.trim() || !project || create.isPending) return
    create.mutate(
      {
        projectId: project.id,
        title: title.trim(),
        description: description.trim() || null,
        typeId: type?.id,
        statusId: status?.id,
        priorityId: priority?.id ?? null,
        assigneeId: assignee?.id ?? null,
        estimate: estimate === NONE ? null : Number(estimate),
        labelIds,
        // From the board: new issues join the sprint shown, if the project was not changed.
        sprintId: defaults.sprintId && project.id === defaults.projectId ? defaults.sprintId : undefined,
      },
      {
        onSuccess: (issue) => {
          toast.success(`${issue.key} created`, {
            description: issue.title,
            action: { label: 'Open', onClick: () => openIssue(issue.key) },
          })
          setTitle('')
          setDescription('')
          if (!more) closeNewIssue()
        },
        onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Could not create the issue'),
      },
    )
  }

  return (
    <DialogContent size="lg" title={
      <span className="flex items-center gap-2 text-[13px] font-medium text-fg-2">
        <Picker value={project?.id ?? null} onChange={setProjectId} placeholder="Project…"
          items={projects.map((p) => ({ value: p.id, label: p.name, icon: <ProjectIcon icon={p.icon} color={p.color} size="xs" />, hint: p.key }))}>
          <PropertyChip icon={project && <ProjectIcon icon={project.icon} color={project.color} size="xs" />} label={project?.key ?? 'Project'} />
        </Picker>
        <span className="text-fg-3">›</span> New issue
      </span>
    }>
      <form
        className="flex flex-col"
        onSubmit={(e) => { e.preventDefault(); submit() }}
        onKeyDown={(e) => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') submit() }}
      >
        <div className="space-y-1 px-5 pt-3">
          <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Issue title" aria-label="Issue title" maxLength={500}
            className="w-full bg-transparent text-lg font-semibold tracking-tight text-fg outline-none placeholder:text-fg-3" />
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Add a description…" aria-label="Description" rows={4}
            className="w-full resize-none bg-transparent text-[13.5px] leading-relaxed text-fg-2 outline-none placeholder:text-fg-3" />
        </div>
        <div className="flex flex-wrap gap-1.5 px-5 pb-4">
          <Picker value={type?.id ?? null} onChange={setTypeId} items={types.map((t) => ({ value: t.id, label: t.name, icon: <IssueTypeIcon type={t} size={14} /> }))}>
            <PropertyChip icon={type && <IssueTypeIcon type={type} size={14} />} label={type?.name ?? 'Type'} />
          </Picker>
          <Picker value={status?.id ?? null} onChange={setStatusId}
            items={workflow.statuses.map((s) => ({ value: s.id, label: s.name, icon: <StatusIcon category={s.category} color={s.color} /> }))}>
            <PropertyChip icon={status && <StatusIcon category={status.category} color={status.color} />} label={status?.name ?? 'Status'} />
          </Picker>
          <Picker value={priority?.id ?? NONE} onChange={setPriorityId}
            items={[...config.priorities.map((p) => ({ value: p.id, label: p.name, icon: <PriorityIcon priority={p} /> })), { value: NONE, label: 'No priority', icon: <PriorityIcon priority={null} /> }]}>
            <PropertyChip icon={<PriorityIcon priority={priority} />} label={priority?.name ?? 'Priority'} muted={!priority} />
          </Picker>
          <Picker value={assigneeId} onChange={setAssigneeId} placeholder="Assign to…"
            items={[
              { value: NONE, label: 'Unassigned', icon: <Avatar member={null} size="sm" /> },
              ...config.members.map((m) => ({ value: m.id, label: m.name, icon: <Avatar member={m} size="sm" />, hint: m.title ?? undefined, keywords: m.email })),
            ]}>
            <PropertyChip icon={<Avatar member={assignee} size="xs" />} label={assignee?.name ?? 'Assignee'} muted={!assignee} />
          </Picker>
          <Picker value={estimate} onChange={setEstimate} width={180} items={ESTIMATES.map((v) => ({ value: v, label: v === NONE ? 'No estimate' : `${v} points` }))}>
            <PropertyChip icon={<Hash className="size-3.5 text-fg-3" />} label={estimate === NONE ? 'Estimate' : `${estimate} pts`} muted={estimate === NONE} />
          </Picker>
          {config.labels.length > 0 && (
            <Picker multiple value={labelIds} onChange={setLabelIds} placeholder="Labels…"
              items={config.labels.map((l) => ({ value: l.id, label: l.name, icon: <span className="size-2 rounded-full" style={{ background: l.color }} /> }))}>
              <PropertyChip icon={<Tag className="size-3.5 text-fg-3" />} label={labels.length ? labels.map((l) => l.name).join(', ') : 'Labels'} muted={!labels.length} />
            </Picker>
          )}
        </div>
        <DialogFooter>
          <label className="mr-auto flex items-center gap-2 text-xs text-fg-2">
            <Switch checked={more} onCheckedChange={setMore} /> Create more
          </label>
          <Button variant="ghost" onClick={closeNewIssue}>Cancel</Button>
          <Button variant="primary" type="submit" disabled={!title.trim() || !project || create.isPending}>
            {create.isPending ? 'Creating…' : 'Create issue'}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}

/** Mounted once by the shell; `openNewIssue()` from anywhere opens it. */
export function NewIssueDialog() {
  const { newIssue, closeNewIssue } = useShell()
  return (
    <Dialog open={!!newIssue} onOpenChange={(o) => !o && closeNewIssue()}>
      {newIssue && <NewIssueForm defaults={newIssue} />}
    </Dialog>
  )
}
