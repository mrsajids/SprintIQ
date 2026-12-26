import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { Hash } from 'lucide-react'
import { useStore } from '@/store/store'
import { useUi } from '@/store/ui'
import type { IssueType, Priority } from '@/mock/types'
import {
  Avatar, Button, Dialog, DialogContent, DialogFooter, IssueTypeIcon, Picker, PriorityIcon, PRIORITY_META, ProjectIcon, PropertyChip, StatusIcon, Switch, TYPE_META,
} from '@/design/ui'

export function NewIssueDialog() {
  const { db, lk, createIssue } = useStore()
  const ui = useUi()
  const navigate = useNavigate()
  const open = ui.createIssue.open

  const defaultProject = lk.projectByKey.get(ui.currentProjectKey)?.id ?? db.projects[0].id
  const [projectId, setProjectId] = useState(defaultProject)
  const [type, setType] = useState<IssueType>('task')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [statusId, setStatusId] = useState('s-todo')
  const [priority, setPriority] = useState<Priority>('medium')
  const [assigneeId, setAssigneeId] = useState<string>('none')
  const [estimate, setEstimate] = useState<string>('3')
  const [more, setMore] = useState(false)

  useEffect(() => {
    if (open) {
      setProjectId(ui.createIssue.defaults.projectId ?? defaultProject)
      setStatusId(ui.createIssue.defaults.statusId ?? 's-todo')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const project = lk.project.get(projectId)!
  const status = lk.status.get(statusId)!
  const assignee = assigneeId === 'none' ? null : lk.member.get(assigneeId)

  const submit = () => {
    if (!title.trim()) return
    const issue = createIssue({
      projectId, type, title, description, statusId, priority,
      assigneeId: assignee?.id ?? null,
      estimate: estimate === 'none' ? null : Number(estimate),
    })
    toast.success(`${issue.key} created`, {
      description: issue.title,
      action: { label: 'View board', onClick: () => navigate(`/p/${project.key}/board`) },
    })
    setTitle('')
    setDescription('')
    if (!more) ui.closeCreateIssue()
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && ui.closeCreateIssue()}>
      <DialogContent size="lg" title={
        <span className="flex items-center gap-2 text-[13px] font-medium text-fg-2">
          <Picker
            value={projectId}
            onChange={setProjectId}
            items={db.projects.map((p) => ({ value: p.id, label: p.name, icon: <ProjectIcon icon={p.icon} color={p.color} size="xs" />, hint: p.key }))}
            placeholder="Project…"
          >
            <PropertyChip icon={<ProjectIcon icon={project.icon} color={project.color} size="xs" />} label={project.key} />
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
            <input
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Issue title"
              className="w-full bg-transparent text-lg font-semibold tracking-tight text-fg outline-none placeholder:text-fg-3"
            />
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Add a description…"
              rows={4}
              className="w-full resize-none bg-transparent text-[13.5px] leading-relaxed text-fg-2 outline-none placeholder:text-fg-3"
            />
          </div>
          <div className="flex flex-wrap gap-1.5 px-5 pb-4">
            <Picker value={type} onChange={setType} items={(['story', 'task', 'bug', 'epic'] as IssueType[]).map((t) => ({ value: t, label: TYPE_META[t].label, icon: <IssueTypeIcon type={t} size={14} /> }))}>
              <PropertyChip icon={<IssueTypeIcon type={type} size={14} />} label={TYPE_META[type].label} />
            </Picker>
            <Picker value={statusId} onChange={setStatusId} items={db.workflow.statuses.map((s) => ({ value: s.id, label: s.name, icon: <StatusIcon category={s.category} /> }))}>
              <PropertyChip icon={<StatusIcon category={status.category} />} label={status.name} />
            </Picker>
            <Picker value={priority} onChange={setPriority} items={(Object.keys(PRIORITY_META) as Priority[]).map((p) => ({ value: p, label: PRIORITY_META[p].label, icon: <PriorityIcon priority={p} /> }))}>
              <PropertyChip icon={<PriorityIcon priority={priority} />} label={PRIORITY_META[priority].label} />
            </Picker>
            <Picker
              value={assigneeId}
              onChange={setAssigneeId}
              placeholder="Assign to…"
              items={[
                { value: 'none', label: 'Unassigned', icon: <Avatar member={null} size="sm" /> },
                ...project.memberIds.map((id) => lk.member.get(id)!).filter((m) => m.role !== 'Viewer').map((m) => ({ value: m.id, label: m.name, icon: <Avatar member={m} size="sm" />, hint: m.title.split(' ').at(-1) })),
              ]}
            >
              <PropertyChip icon={<Avatar member={assignee} size="xs" />} label={assignee?.name ?? 'Assignee'} muted={!assignee} />
            </Picker>
            <Picker value={estimate} onChange={setEstimate} width={180} items={['none', '1', '2', '3', '5', '8', '13'].map((v) => ({ value: v, label: v === 'none' ? 'No estimate' : `${v} points` }))}>
              <PropertyChip icon={<Hash className="size-3.5 text-fg-3" />} label={estimate === 'none' ? 'Estimate' : `${estimate} pts`} muted={estimate === 'none'} />
            </Picker>
          </div>
          <DialogFooter>
            <label className="mr-auto flex items-center gap-2 text-xs text-fg-2">
              <Switch checked={more} onCheckedChange={setMore} /> Create more
            </label>
            <Button variant="ghost" onClick={ui.closeCreateIssue}>Cancel</Button>
            <Button variant="primary" type="submit" disabled={!title.trim()}>Create issue</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
