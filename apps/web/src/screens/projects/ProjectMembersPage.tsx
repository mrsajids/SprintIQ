import { useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { ChevronDown, Crown, Plus, SearchX, UserMinus, UserRound } from 'lucide-react'
import { ApiError } from '@/api'
import { useCan, useMembers, useProjectMemberActions, useProjectMembers, useRoles, type ProjectMember } from '@/features/team'
import { Avatar, Badge, Button, Card, EmptyState, Picker, Skeleton } from '@/design/ui'
import { useShell } from '@/shell/shell-context'
import { Page, formatDate } from '../common'

const INHERIT = '__workspace'
const errorText = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback)

export function ProjectMembersPage() {
  const { key } = useParams()
  const { workspace, projects } = useShell()
  const project = projects.find((p) => p.key === key)
  const ws = workspace?.id
  const can = useCan(ws)
  const team = useProjectMembers(ws, project?.id)
  const everyone = useMembers(ws)
  const roles = useRoles(ws)
  const { set, add, remove } = useProjectMemberActions(ws, project?.id)

  if (!project) return <EmptyState className="h-full" icon={<SearchX />} title="Project not found" description={`No project with key “${key}” in this workspace.`} />

  const canEdit = can('project.edit', project.id)
  const list = team.data ?? []
  const outside = (everyone.data ?? []).filter((m) => !list.some((t) => t.userId === m.userId))
  const roleItems = [
    { value: INHERIT, label: 'Workspace role', hint: 'No project role' },
    ...(roles.data?.roles ?? []).filter((r) => r.systemKey !== 'owner').map((r) => ({
      value: r.id, label: r.name, icon: <span className="size-2 rounded-full" style={{ background: r.color }} />,
    })),
  ]
  const onError = (e: unknown) => toast.error(errorText(e, 'Could not update the project team'))
  const setRole = (m: ProjectMember, value: string) => {
    const roleId = value === INHERIT ? null : value
    if (roleId === (m.projectRole?.id ?? null)) return
    set.mutate({ userId: m.userId, roleId }, { onSuccess: (r) => toast.success(`${m.name} is ${r.effectiveRole.name} in ${project.name}`), onError })
  }
  const drop = (m: ProjectMember) => {
    if (!window.confirm(`Remove ${m.name} from the ${project.name} team? Their project role is cleared.`)) return
    remove.mutate(m.userId, { onSuccess: () => toast.success(`${m.name} removed from the team`), onError })
  }

  return (
    <Page
      title="Members"
      description={`${project.name} · ${list.length} ${list.length === 1 ? 'person' : 'people'} on the team`}
      actions={canEdit && outside.length > 0 && (
        <Picker
          items={outside.map((m) => ({ value: m.userId, label: m.name, hint: m.email, icon: <Avatar member={{ id: m.userId, name: m.name, avatarColor: m.avatarColor }} size="sm" />, keywords: m.email }))}
          value={null}
          onChange={(userId) => add.mutate(userId, { onSuccess: (r) => toast.success(`${r.name} added`), onError })}
          placeholder="Add someone from the workspace…"
          width={300}
        >
          <Button variant="primary"><Plus />Add people</Button>
        </Picker>
      )}
    >
      <p className="mb-3 text-[13px] text-fg-2">
        A project role replaces someone's workspace role inside this project only, to give more or less access here. Everyone in the workspace can still see the project.
      </p>
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[680px] text-[13px]">
          <thead>
            <tr className="border-b border-line text-left text-xs text-fg-3">
              <th className="px-4 py-2 font-medium">Person</th>
              <th className="px-2 py-2 font-medium">Workspace role</th>
              <th className="px-2 py-2 font-medium">Project role</th>
              <th className="px-2 py-2 font-medium">Access here</th>
              <th className="px-2 py-2 font-medium">Added</th>
              <th className="w-10" />
            </tr>
          </thead>
          <tbody>
            {team.isLoading && [0, 1, 2].map((i) => <tr key={i}><td colSpan={6} className="px-4 py-2"><Skeleton className="h-8" /></td></tr>)}
            {list.map((m) => {
              const owner = m.workspaceRole.systemKey === 'owner'
              const lead = project.lead?.id === m.userId
              return (
                <tr key={m.userId} className="border-b border-line last:border-b-0">
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-3">
                      <Avatar member={{ id: m.userId, name: m.name, avatarColor: m.avatarColor }} size="lg" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 truncate font-medium">{m.name}{lead && <Badge tone="info">Lead</Badge>}</div>
                        <div className="truncate text-xs text-fg-3">{m.email}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-2"><Badge dot={m.workspaceRole.color}>{m.workspaceRole.name}</Badge></td>
                  <td className="px-2">
                    {owner ? <span className="inline-flex items-center gap-1 text-xs text-fg-3"><Crown className="size-3.5 text-warning" />Full access</span>
                      : canEdit ? (
                        <Picker items={roleItems} value={m.projectRole?.id ?? INHERIT} onChange={(v) => setRole(m, v)} placeholder="Find a role…">
                          <Button variant="ghost" size="sm" className="justify-between">
                            {m.projectRole ? <Badge dot={m.projectRole.color}>{m.projectRole.name}</Badge> : <span className="text-fg-3">None</span>}
                            <ChevronDown className="text-fg-3" />
                          </Button>
                        </Picker>
                      ) : m.projectRole ? <Badge dot={m.projectRole.color}>{m.projectRole.name}</Badge> : <span className="text-fg-3">None</span>}
                  </td>
                  <td className="px-2 font-medium">{m.effectiveRole.name}</td>
                  <td className="px-2 text-fg-3">{formatDate(m.addedAt)}</td>
                  <td className="px-2">
                    {canEdit && !owner && (
                      <Button variant="ghost" size="icon-xs" onClick={() => drop(m)} aria-label={`Remove ${m.name} from the team`}><UserMinus /></Button>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {!team.isLoading && !list.length && <EmptyState icon={<UserRound />} title="No one on this team yet" description="Add people from the workspace." />}
      </Card>
    </Page>
  )
}
