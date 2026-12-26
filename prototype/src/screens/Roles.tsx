// Custom roles (Settings → Roles) and project-level role assignment (Project → Members).
import { useState } from 'react'
import { Check, Copy, Lock, Plus, ShieldCheck, Trash2, UserPlus, X } from 'lucide-react'
import { toast } from 'sonner'
import { useStore } from '@/store/store'
import { PERMISSIONS } from '@/mock/content'
import type { DB, Member, Permission, Project, RoleDef } from '@/mock/types'
import { cn } from '@/lib/utils'
import {
  Avatar, Badge, Button, Card, Dialog, DialogContent, DialogFooter, Field, Input, Picker, PropertyChip, Switch, Textarea, Tooltip,
} from '@/design/ui'
import { Page, useRouteProject } from './common'

const COLORS = ['#6366f1', '#0ea5e9', '#14b8a6', '#10b981', '#f59e0b', '#f97316', '#ef4444', '#ec4899', '#a855f7', '#64748b']

/* -------------------------------- Helpers -------------------------------- */

/** The role a member has in a project: the project override, or their workspace role. Owners stay Owners. */
export function effectiveRole(project: Project, member: Member): { roleId: string; inherited: boolean } {
  if (member.role === 'Owner') return { roleId: 'Owner', inherited: true }
  const override = project.memberRoles[member.id]
  return override ? { roleId: override, inherited: false } : { roleId: member.role, inherited: true }
}

export function RoleBadge({ roleId, muted }: { roleId: string; muted?: boolean }) {
  const { db } = useStore()
  const role = db.roles.find((r) => r.id === roleId)
  if (!role) return <Badge>Unknown</Badge>
  return (
    <span
      className={cn('inline-flex h-5 items-center gap-1 whitespace-nowrap rounded-[5px] px-1.5 text-[11px] font-medium', muted && 'opacity-70')}
      style={{ background: `color-mix(in oklab, ${role.color} 14%, transparent)`, color: role.color }}
    >
      {role.id === 'Owner' && <ShieldCheck className="size-3" />}
      {role.name}
    </span>
  )
}

/** How many people hold a role anywhere (workspace role or project override). */
function usage(db: DB, roleId: string) {
  const ws = db.members.filter((m) => m.role === roleId).length
  const proj = db.projects.reduce((n, p) => n + Object.values(p.memberRoles).filter((r) => r === roleId).length, 0)
  return { ws, proj }
}

/* ----------------------------- Create dialog ----------------------------- */

function CreateRoleDialog({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (o: boolean) => void; onCreated: (id: string) => void }) {
  const { db, mutate } = useStore()
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [color, setColor] = useState(COLORS[4])
  const [template, setTemplate] = useState('Member')
  const exists = db.roles.some((r) => r.name.toLowerCase() === name.trim().toLowerCase())

  const create = () => {
    const base = db.roles.find((r) => r.id === template)
    const role: RoleDef = {
      id: `role-${Date.now().toString(36)}`, name: name.trim(), description: description.trim() || 'Custom role',
      color, permissions: base ? [...base.permissions] : [], builtIn: false,
    }
    mutate((d) => ({ ...d, roles: [...d.roles, role] }))
    toast.success(`Role “${role.name}” created`, { description: base ? `Permissions copied from ${base.name}` : undefined })
    onCreated(role.id)
    setName(''); setDescription('')
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Create role" description="Custom roles can be used for the whole workspace or for a single project.">
        <div className="grid gap-4 px-5 py-4">
          <Field label="Name" hint={exists ? 'A role with this name already exists.' : undefined}>
            <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Release Manager" />
          </Field>
          <Field label="Description"><Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What is this role for?" /></Field>
          <Field label="Color">
            <div className="flex flex-wrap gap-1.5">
              {COLORS.map((c) => (
                <button key={c} type="button" aria-label={c} onClick={() => setColor(c)}
                  className={cn('size-6 rounded-full transition-transform hover:scale-110', color === c && 'ring-2 ring-fg ring-offset-2 ring-offset-raised')} style={{ background: c }} />
              ))}
            </div>
          </Field>
          <Field label="Start from" hint="Copies that role's permissions. You can adjust them after.">
            <div className="flex flex-wrap gap-1.5">
              {[{ id: 'none', name: 'Blank' }, ...db.roles.filter((r) => r.id !== 'Owner')].map((r) => (
                <button key={r.id} type="button" onClick={() => setTemplate(r.id)}
                  className={cn('h-7 rounded-md border px-2.5 text-xs font-medium transition-colors', template === r.id ? 'border-primary bg-primary-soft text-primary' : 'border-line text-fg-2 hover:bg-subtle')}>
                  {r.name}
                </button>
              ))}
            </div>
          </Field>
        </div>
        <DialogFooter>
          <span className="mr-auto"><RolePreview name={name || 'New role'} color={color} /></span>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="primary" disabled={!name.trim() || exists} onClick={create}>Create role</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function RolePreview({ name, color }: { name: string; color: string }) {
  return <span className="inline-flex h-5 items-center rounded-[5px] px-1.5 text-[11px] font-medium" style={{ background: `color-mix(in oklab, ${color} 14%, transparent)`, color }}>{name}</span>
}

/* ---------------------------- Settings → Roles --------------------------- */

export function RolesSettings() {
  const { db, mutate } = useStore()
  const [selected, setSelected] = useState('Member')
  const [creating, setCreating] = useState(false)
  const role = db.roles.find((r) => r.id === selected) ?? db.roles[0]
  const locked = role.id === 'Owner'
  const u = usage(db, role.id)

  const update = (patch: Partial<RoleDef>) => mutate((d) => ({ ...d, roles: d.roles.map((r) => (r.id === role.id ? { ...r, ...patch } : r)) }))
  const toggle = (p: Permission) => update({ permissions: role.permissions.includes(p) ? role.permissions.filter((x) => x !== p) : [...role.permissions, p] })

  const duplicate = () => {
    const id = `role-${Date.now().toString(36)}`
    mutate((d) => ({ ...d, roles: [...d.roles, { ...role, id, name: `${role.name} (copy)`, builtIn: false }] }))
    setSelected(id)
    toast.success(`Duplicated ${role.name}`)
  }

  const remove = () => {
    // Anyone holding this role falls back to Member (workspace) or inherits (project).
    mutate((d) => ({
      ...d,
      roles: d.roles.filter((r) => r.id !== role.id),
      members: d.members.map((m) => (m.role === role.id ? { ...m, role: 'Member' } : m)),
      projects: d.projects.map((p) => ({ ...p, memberRoles: Object.fromEntries(Object.entries(p.memberRoles).filter(([, r]) => r !== role.id)) })),
    }))
    toast(`Role “${role.name}” deleted`, { description: u.ws + u.proj ? `${u.ws + u.proj} assignment(s) moved back to Member / inherited` : undefined })
    setSelected('Member')
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
      {/* Role list */}
      <Card className="h-fit overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <span className="text-[13px] font-semibold">Roles <span className="font-normal text-fg-3">{db.roles.length}</span></span>
          <Button size="xs" variant="primary" onClick={() => setCreating(true)}><Plus />Create role</Button>
        </div>
        <div className="p-1.5">
          {db.roles.map((r) => {
            const n = usage(db, r.id)
            return (
              <button key={r.id} onClick={() => setSelected(r.id)}
                className={cn('flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors', selected === r.id ? 'bg-primary-soft' : 'hover:bg-subtle')}>
                <span className="size-2.5 shrink-0 rounded-full" style={{ background: r.color }} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 text-[13px] font-medium">{r.name}{r.builtIn && <Lock className="size-3 text-fg-3" />}</span>
                  <span className="block text-[11.5px] text-fg-3">{r.permissions.length} permissions · {n.ws + n.proj} assigned</span>
                </span>
              </button>
            )
          })}
        </div>
      </Card>

      {/* Role editor */}
      <Card key={role.id} className="animate-fade-in">
        <div className="flex flex-wrap items-start gap-3 border-b border-line p-5">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl" style={{ background: `color-mix(in oklab, ${role.color} 15%, transparent)`, color: role.color }}>
            <ShieldCheck className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            {role.builtIn ? (
              <h3 className="flex items-center gap-2 text-base font-semibold">{role.name}<Badge tone="outline">Built-in</Badge></h3>
            ) : (
              <input value={role.name} onChange={(e) => update({ name: e.target.value })}
                className="w-full rounded-md bg-transparent text-base font-semibold outline-none hover:bg-subtle focus:bg-subtle focus:px-1.5" />
            )}
            {role.builtIn ? (
              <p className="mt-0.5 text-[13px] text-fg-2">{role.description}</p>
            ) : (
              <input value={role.description} onChange={(e) => update({ description: e.target.value })} placeholder="Add a description"
                className="mt-0.5 w-full rounded-md bg-transparent text-[13px] text-fg-2 outline-none hover:bg-subtle focus:bg-subtle focus:px-1.5" />
            )}
            <p className="mt-2 text-xs text-fg-3">{u.ws} workspace member{u.ws === 1 ? '' : 's'} · {u.proj} project assignment{u.proj === 1 ? '' : 's'}</p>
          </div>
          <div className="flex items-center gap-1">
            <Tooltip content="Duplicate role"><Button variant="ghost" size="icon-sm" onClick={duplicate} aria-label="Duplicate"><Copy /></Button></Tooltip>
            {!role.builtIn && <Tooltip content="Delete role"><Button variant="danger-ghost" size="icon-sm" onClick={remove} aria-label="Delete"><Trash2 /></Button></Tooltip>}
          </div>
        </div>

        {!role.builtIn && (
          <div className="flex items-center gap-2 border-b border-line px-5 py-3">
            <span className="mr-1 text-xs text-fg-3">Color</span>
            {COLORS.map((c) => (
              <button key={c} aria-label={c} onClick={() => update({ color: c })}
                className={cn('size-5 rounded-full transition-transform hover:scale-110', role.color === c && 'ring-2 ring-fg ring-offset-2 ring-offset-surface')} style={{ background: c }} />
            ))}
          </div>
        )}

        <div className="space-y-6 p-5">
          {locked && <p className="flex items-center gap-2 rounded-lg bg-subtle px-3 py-2 text-xs text-fg-2"><Lock className="size-3.5" />The Owner role always has every permission.</p>}
          {(['Workspace', 'Project'] as const).map((scope) => (
            <div key={scope}>
              <div className="mb-2 flex items-baseline gap-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-fg-3">{scope} permissions</h4>
                {scope === 'Project' && <span className="text-[11.5px] text-fg-3">Apply inside each project where this role is used</span>}
              </div>
              <div className="divide-y divide-line overflow-hidden rounded-lg border border-line">
                {PERMISSIONS.filter((p) => p.scope === scope).map((p) => (
                  <label key={p.id} className={cn('flex items-center gap-3 px-3.5 py-2.5', !locked && 'cursor-pointer hover:bg-subtle/50')}>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-medium">{p.label}</span>
                      <span className="block text-xs text-fg-3">{p.description}</span>
                    </span>
                    <Switch checked={role.permissions.includes(p.id)} disabled={locked} onCheckedChange={() => toggle(p.id)} />
                  </label>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Card>

      <CreateRoleDialog open={creating} onOpenChange={setCreating} onCreated={setSelected} />
    </div>
  )
}

/* ---------------------------- Project → Members --------------------------- */

export function ProjectMembers() {
  const project = useRouteProject()
  const { db, lk, mutate } = useStore()
  const members = project.memberIds.map((id) => lk.member.get(id)!).filter(Boolean)
  const outside = db.members.filter((m) => !project.memberIds.includes(m.id))
  const assignable = db.roles.filter((r) => r.id !== 'Owner')

  const setProjectRole = (memberId: string, roleId: string | null) =>
    mutate((d) => ({
      ...d,
      projects: d.projects.map((p) => {
        if (p.id !== project.id) return p
        const memberRoles = { ...p.memberRoles }
        if (roleId) memberRoles[memberId] = roleId
        else delete memberRoles[memberId]
        return { ...p, memberRoles }
      }),
    }))

  const add = (memberId: string) => {
    mutate((d) => ({ ...d, projects: d.projects.map((p) => (p.id === project.id ? { ...p, memberIds: [...p.memberIds, memberId] } : p)) }))
    toast.success(`${lk.member.get(memberId)?.name} added to ${project.name}`)
  }
  const remove = (memberId: string) => {
    mutate((d) => ({
      ...d,
      projects: d.projects.map((p) => {
        if (p.id !== project.id) return p
        const memberRoles = { ...p.memberRoles }
        delete memberRoles[memberId]
        return { ...p, memberIds: p.memberIds.filter((x) => x !== memberId), memberRoles }
      }),
    }))
    toast(`${lk.member.get(memberId)?.name} removed from ${project.name}`)
  }

  const overrides = Object.keys(project.memberRoles).length

  return (
    <Page
      title="Members"
      description={`${members.length} people in ${project.name} · ${overrides} with a project-specific role`}
      actions={
        <Picker
          value={null}
          onChange={add}
          placeholder="Add a workspace member…"
          emptyText="Everyone is already in this project"
          align="end"
          width={280}
          items={outside.map((m) => ({ value: m.id, label: m.name, icon: <Avatar member={m} size="sm" />, hint: m.title.split(' ').slice(-1)[0] }))}
        >
          <Button variant="primary"><UserPlus />Add member</Button>
        </Picker>
      }
    >
      <div className="mb-4 flex items-start gap-3 rounded-xl border border-line bg-surface p-3.5 text-[13px] text-fg-2">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
        <p>
          Everyone starts with their <span className="font-medium text-fg">workspace role</span>. Pick a different
          <span className="font-medium text-fg"> project role</span> to give someone more or less access in {project.name} only.
          Create new roles in <span className="font-medium text-fg">Settings → Roles</span>.
        </p>
      </div>

      <Card className="overflow-hidden">
        <div className="grid grid-cols-[minmax(0,1fr)_130px_200px_36px] items-center gap-3 border-b border-line bg-subtle/50 px-4 py-2 text-[11px] font-medium uppercase tracking-wider text-fg-3 max-md:hidden">
          <span>Member</span><span>Workspace role</span><span>Project role</span><span />
        </div>
        {members.map((m) => {
          const eff = effectiveRole(project, m)
          const role = db.roles.find((r) => r.id === eff.roleId)
          const isOwner = m.role === 'Owner'
          return (
            <div key={m.id} className="grid grid-cols-[minmax(0,1fr)_130px_200px_36px] items-center gap-3 border-b border-line px-4 py-3 last:border-0 max-md:grid-cols-[minmax(0,1fr)_auto]">
              <div className="flex min-w-0 items-center gap-3">
                <Avatar member={m} size="lg" presence />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[13px] font-medium">
                    <span className="truncate">{m.name}</span>
                    {project.leadId === m.id && <Badge tone="warning">Lead</Badge>}
                  </div>
                  <div className="truncate text-xs text-fg-3">{m.title}</div>
                </div>
              </div>
              <div className="max-md:hidden"><RoleBadge roleId={m.role} muted /></div>
              <div>
                {isOwner ? (
                  <span className="flex items-center gap-1.5 px-1.5 text-xs text-fg-3"><Lock className="size-3" />Owner everywhere</span>
                ) : (
                  <Picker
                    value={eff.inherited ? '__inherit' : eff.roleId}
                    onChange={(v) => setProjectRole(m.id, v === '__inherit' ? null : v)}
                    width={260}
                    items={[
                      { value: '__inherit', label: `Inherit (${db.roles.find((r) => r.id === m.role)?.name})`, icon: <span className="size-2 rounded-full border border-fg-3" /> },
                      ...assignable.map((r) => ({ value: r.id, label: r.name, icon: <span className="size-2 rounded-full" style={{ background: r.color }} />, hint: `${r.permissions.length} perms` })),
                    ]}
                  >
                    <PropertyChip
                      className={cn('w-full justify-start', !eff.inherited && 'border-primary/40')}
                      icon={<span className="size-2 rounded-full" style={{ background: role?.color }} />}
                      label={eff.inherited ? <span>{role?.name} <span className="text-fg-3">· inherited</span></span> : role?.name}
                    />
                  </Picker>
                )}
              </div>
              <div className="max-md:hidden">
                {!isOwner && (
                  <Tooltip content="Remove from project">
                    <Button variant="ghost" size="icon-xs" onClick={() => remove(m.id)} aria-label="Remove"><X /></Button>
                  </Tooltip>
                )}
              </div>
            </div>
          )
        })}
      </Card>

      {/* What the project roles allow */}
      <h3 className="mb-3 mt-8 text-[13px] font-semibold">What each role can do in this project</h3>
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-[13px]">
          <thead>
            <tr className="border-b border-line text-left">
              <th className="px-4 py-2.5 text-[11px] font-medium uppercase tracking-wider text-fg-3">Permission</th>
              {db.roles.map((r) => <th key={r.id} className="px-3 py-2.5 text-center"><RoleBadge roleId={r.id} /></th>)}
            </tr>
          </thead>
          <tbody>
            {PERMISSIONS.filter((p) => p.scope === 'Project').map((p) => (
              <tr key={p.id} className="border-b border-line last:border-0">
                <td className="px-4 py-2.5">{p.label}</td>
                {db.roles.map((r) => (
                  <td key={r.id} className="px-3 py-2.5 text-center">
                    {r.permissions.includes(p.id) ? <Check className="mx-auto size-4 text-success" /> : <span className="text-fg-3">—</span>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </Page>
  )
}
