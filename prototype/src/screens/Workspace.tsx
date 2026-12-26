// Team and Settings: simple views.
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { UserPlus } from 'lucide-react'
import { toast } from 'sonner'
import { useStore } from '@/store/store'
import { isDone } from '@/store/selectors'
import type { Role } from '@/mock/types'
import { Avatar, Badge, Button, Card, CardBody, CardHeader, Field, Input, Picker, Progress, PropertyChip, StatusIcon, Switch, Tabs, TabsContent, TabsList, TabsTrigger } from '@/design/ui'
import { RoleBadge, RolesSettings } from './Roles'
import { Page } from './common'
import { IssueViewSetting } from '@/shell/IssueDetail'

export function Team() {
  const { db, lk, mutate } = useStore()
  const setRole = (id: string, role: Role) => mutate((d) => ({ ...d, members: d.members.map((m) => (m.id === id ? { ...m, role } : m)) }))
  const assignable = db.roles.filter((r) => r.id !== 'Owner')
  return (
    <Page title="Team" description={`${db.members.length} members in ${db.workspaces[0].name} · workspace roles apply everywhere unless a project overrides them`}
      actions={<Button variant="primary" onClick={() => toast.success('Invite sent (mock)')}><UserPlus />Invite member</Button>}>
      <Card className="overflow-hidden">
        {db.members.map((m) => {
          const open = db.issues.filter((i) => i.assigneeId === m.id && !isDone(db, i) && i.sprintId && lk.sprint.get(i.sprintId)?.state === 'active')
          const pts = open.reduce((a, i) => a + (i.estimate ?? 0), 0)
          const role = db.roles.find((r) => r.id === m.role)
          const projectRoles = db.projects.filter((p) => p.memberIds.includes(m.id) && p.memberRoles[m.id])
          return (
            <div key={m.id} className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3 last:border-0">
              <Avatar member={m} size="lg" presence />
              <div className="min-w-[200px] flex-1">
                <div className="text-[13px] font-medium">{m.name}</div>
                <div className="text-xs text-fg-3">{m.title} · {m.email}</div>
                {projectRoles.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {projectRoles.map((p) => (
                      <Link key={p.id} to={`/p/${p.key}/members`} className="inline-flex h-5 items-center gap-1 rounded-[5px] border border-line px-1.5 text-[11px] text-fg-2 hover:bg-subtle">
                        <span className="font-mono text-fg-3">{p.key}</span>{db.roles.find((r) => r.id === p.memberRoles[m.id])?.name}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
              <div className="w-40">
                <div className="mb-1 text-[11px] text-fg-3">{open.length} issues · {pts}/{m.capacity} pts</div>
                <Progress size="sm" value={m.capacity ? pts / m.capacity : 0} color={pts > m.capacity ? 'var(--danger)' : undefined} />
              </div>
              <div className="w-44">
                {m.role === 'Owner' ? (
                  <RoleBadge roleId="Owner" />
                ) : (
                  <Picker value={m.role} onChange={(v) => setRole(m.id, v)} align="end" width={240}
                    items={assignable.map((r) => ({ value: r.id, label: r.name, icon: <span className="size-2 rounded-full" style={{ background: r.color }} />, hint: r.builtIn ? undefined : 'Custom' }))}>
                    <PropertyChip className="w-full justify-start" icon={<span className="size-2 rounded-full" style={{ background: role?.color }} />} label={role?.name ?? m.role} />
                  </Picker>
                )}
              </div>
            </div>
          )
        })}
      </Card>
    </Page>
  )
}

export function Settings() {
  const { db } = useStore()
  const [params] = useSearchParams()
  const [tab, setTab] = useState(params.get('tab') ?? 'general')
  return (
    <Page title="Settings" description="Workspace configuration">
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList variant="underline">
          <TabsTrigger value="general">General</TabsTrigger>
          <TabsTrigger value="workflow">Workflow</TabsTrigger>
          <TabsTrigger value="roles">Roles & permissions</TabsTrigger>
        </TabsList>

        <TabsContent value="workflow" className="mt-5">
          <Card>
            <CardHeader title={db.workflow.name} description="Statuses issues move through. Drag-to-reorder and transitions come with the real build." />
            <CardBody className="space-y-2">
              {db.workflow.statuses.map((s) => (
                <div key={s.id} className="flex items-center gap-3 rounded-lg border border-line px-3 py-2.5">
                  <StatusIcon category={s.category} />
                  <span className="flex-1 text-[13px] font-medium">{s.name}</span>
                  <Badge tone="outline" className="capitalize">{s.category.replace('_', ' ')}</Badge>
                  <span className="w-20 text-right text-xs text-fg-3">{s.wipLimit ? `WIP ${s.wipLimit}` : 'No limit'}</span>
                </div>
              ))}
              <Button variant="ghost" size="sm" onClick={() => toast('Add status (mock)')}>+ Add status</Button>
            </CardBody>
          </Card>
        </TabsContent>

        <TabsContent value="roles" className="mt-5">
          <RolesSettings />
        </TabsContent>

        <TabsContent value="general" className="mt-5 space-y-4">
          <Card className="max-w-2xl">
            <CardHeader title="Open issues as" description="Choose how an issue opens when you click it anywhere in SprintIQ." />
            <CardBody><IssueViewSetting /></CardBody>
          </Card>
          <Card className="max-w-2xl">
            <CardBody className="space-y-4">
              <Field label="Workspace name"><Input defaultValue={db.workspaces[0].name} /></Field>
              <Field label="Default sprint length"><Input defaultValue="2 weeks" /></Field>
              <label className="flex items-center justify-between text-[13px]">Allow guests to view public projects <Switch defaultChecked /></label>
              <label className="flex items-center justify-between text-[13px]">Email digest every morning <Switch /></label>
              <Button variant="primary" onClick={() => toast.success('Settings saved (mock)')}>Save changes</Button>
            </CardBody>
          </Card>
        </TabsContent>
      </Tabs>
    </Page>
  )
}
