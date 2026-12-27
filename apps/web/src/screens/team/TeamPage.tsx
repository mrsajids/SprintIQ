import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Crown, LogOut, Mail, MoreHorizontal, Pencil, Plus, RefreshCw, Search, ShieldCheck, Trash2, UserMinus, Users } from 'lucide-react'
import { ApiError } from '@/api'
import { cn, timeAgo } from '@/lib/utils'
import { useAuth } from '@/features/auth'
import {
  useCan, useInvitationActions, useInvitations, useMemberActions, useMembers, useRoleActions, useRoles,
  type Invitation, type Member, type PermissionDef, type Role,
} from '@/features/team'
import {
  Avatar, Badge, Button, Card, Dialog, DialogContent, DialogFooter, EmptyState, Input, Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger,
  Progress, Skeleton, Tabs, TabsContent, TabsList, TabsTrigger, Tooltip,
} from '@/design/ui'
import { useShell } from '@/shell/shell-context'
import { Page, formatDate } from '../common'
import { CopyLink, InviteDialog, RoleDialog, RolePicker, type RoleDialogState } from './TeamDialogs'

const errorText = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback)

export function RoleBadge({ role }: { role: { name: string; color: string } }) {
  return <Badge dot={role.color}>{role.name}</Badge>
}

/* --------------------------------- Members -------------------------------- */

function CapacityInput({ member, onSave, disabled }: { member: Member; onSave: (n: number) => void; disabled: boolean }) {
  const [value, setValue] = useState(String(member.capacity))
  const commit = () => {
    const n = Number(value)
    if (Number.isInteger(n) && n >= 0 && n <= 200 && n !== member.capacity) onSave(n)
    else setValue(String(member.capacity))
  }
  if (disabled) return <span className="tabular text-fg-2">{member.capacity} pts</span>
  return (
    <label className="flex items-center gap-1 text-fg-3">
      <input
        type="number" min={0} max={200} value={value} aria-label={`${member.name} capacity`}
        onChange={(e) => setValue(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        className="h-7 w-14 rounded-md border border-line bg-surface px-1.5 text-right text-[13px] text-fg tabular outline-none focus:border-primary"
      />
      pts
    </label>
  )
}

function MembersTab({ workspaceId, roles }: { workspaceId: string; roles: Role[] }) {
  const { user } = useAuth()
  const can = useCan(workspaceId)
  const members = useMembers(workspaceId)
  const { update, remove } = useMemberActions(workspaceId)
  const [q, setQ] = useState('')
  const canManage = can('member.manage')
  const meOwner = members.data?.find((m) => m.userId === user?.id)?.role.systemKey === 'owner'

  const list = useMemo(() => {
    const s = q.trim().toLowerCase()
    return (members.data ?? []).filter((m) => !s || `${m.name} ${m.email} ${m.title ?? ''}`.toLowerCase().includes(s))
  }, [members.data, q])

  const onError = (e: unknown) => toast.error(errorText(e, 'Could not update the member'))
  const changeRole = (m: Member, roleId: string) => update.mutate({ userId: m.userId, roleId }, { onSuccess: () => toast.success(`${m.name} is now ${roles.find((r) => r.id === roleId)?.name}`), onError })
  const transfer = (m: Member) => {
    if (!window.confirm(`Make ${m.name} the owner? You will become an Admin. Only the owner can undo this.`)) return
    changeRole(m, roles.find((r) => r.systemKey === 'owner')!.id)
  }
  const removeMember = (m: Member) => {
    const self = m.userId === user?.id
    const text = self ? 'Leave this workspace? You will need a new invitation to come back.' : `Remove ${m.name} from the workspace? Their open issues will be unassigned.`
    if (!window.confirm(text)) return
    remove.mutate(m.userId, {
      onSuccess: (r) => {
        toast.success(self ? 'You left the workspace' : `${m.name} removed${r.unassignedIssues ? ` · ${r.unassignedIssues} issues unassigned` : ''}`)
        if (self) window.location.assign('/dashboard')
      },
      onError,
    })
  }

  return (
    <div className="space-y-3">
      <div className="w-64"><Input icon={<Search />} placeholder="Search people…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search people" /></div>
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-[13px]">
          <thead>
            <tr className="border-b border-line text-left text-xs text-fg-3">
              <th className="px-4 py-2 font-medium">Person</th>
              <th className="px-2 py-2 font-medium">Role</th>
              <th className="px-2 py-2 font-medium">Capacity / sprint</th>
              <th className="px-2 py-2 font-medium">Open work</th>
              <th className="px-2 py-2 font-medium">Joined</th>
              <th className="w-10" />
            </tr>
          </thead>
          <tbody>
            {members.isLoading && [0, 1, 2].map((i) => <tr key={i}><td colSpan={6} className="px-4 py-2"><Skeleton className="h-8" /></td></tr>)}
            {list.map((m) => {
              const self = m.userId === user?.id
              const owner = m.role.systemKey === 'owner'
              const load = m.capacity ? m.openPoints / m.capacity : m.openPoints ? 1.5 : 0
              return (
                <tr key={m.userId} className="border-b border-line last:border-b-0">
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-3">
                      <Avatar member={{ id: m.userId, name: m.name, avatarColor: m.avatarColor }} size="lg" />
                      <div className="min-w-0">
                        <div className="truncate font-medium text-fg">{m.name}{self && <span className="ml-1.5 text-xs font-normal text-fg-3">(you)</span>}</div>
                        <div className="truncate text-xs text-fg-3">{m.title ? `${m.title} · ` : ''}{m.email}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-2">
                    {canManage && !owner ? (
                      <RolePicker roles={roles.filter((r) => r.systemKey !== 'owner')} value={m.role.id} onChange={(id) => id !== m.role.id && changeRole(m, id)} />
                    ) : (
                      <span className="inline-flex items-center gap-1">{owner && <Crown className="size-3.5 text-warning" />}<RoleBadge role={m.role} /></span>
                    )}
                  </td>
                  <td className="px-2"><CapacityInput key={m.capacity} member={m} disabled={!canManage && !self} onSave={(capacity) => update.mutate({ userId: m.userId, capacity }, { onError })} /></td>
                  <td className="px-2">
                    <Tooltip content={`${m.openIssues} open issue${m.openIssues === 1 ? '' : 's'} · ${m.openPoints} of ${m.capacity} pts`}>
                      <div className="w-32">
                        <div className="mb-1 flex justify-between text-[11px] text-fg-3 tabular"><span>{m.openIssues} issues</span><span>{m.openPoints} pts</span></div>
                        <Progress size="sm" value={Math.min(1, load)} color={load > 1 ? 'var(--danger)' : undefined} />
                      </div>
                    </Tooltip>
                  </td>
                  <td className="px-2 text-fg-3">{formatDate(m.joinedAt)}</td>
                  <td className="px-2">
                    {!owner && (self || canManage) && (
                      <Menu>
                        <MenuTrigger asChild><Button variant="ghost" size="icon-xs" aria-label={`${m.name} actions`}><MoreHorizontal /></Button></MenuTrigger>
                        <MenuContent align="end" className="w-48">
                          {meOwner && <MenuItem onSelect={() => transfer(m)}><Crown />Make owner</MenuItem>}
                          {meOwner && <MenuSeparator />}
                          {self ? <MenuItem danger onSelect={() => removeMember(m)}><LogOut />Leave workspace</MenuItem>
                            : <MenuItem danger onSelect={() => removeMember(m)}><UserMinus />Remove from workspace</MenuItem>}
                        </MenuContent>
                      </Menu>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {!members.isLoading && !list.length && <EmptyState icon={<Users />} title="No one matches" description="Try another name or email." />}
      </Card>
    </div>
  )
}

/* ------------------------------- Invitations ------------------------------ */

function InvitationsTab({ workspaceId, onInvite }: { workspaceId: string; onInvite: () => void }) {
  const invitations = useInvitations(workspaceId)
  const { resend, revoke } = useInvitationActions(workspaceId)
  const [link, setLink] = useState<{ email: string; token: string } | null>(null)

  const newLink = (i: Invitation) =>
    resend.mutate(i.id, { onSuccess: (r) => setLink({ email: i.email, token: r.token }), onError: (e) => toast.error(errorText(e, 'Could not make a new link')) })
  const cancel = (i: Invitation) => {
    if (!window.confirm(`Revoke the invitation for ${i.email}? The link stops working.`)) return
    revoke.mutate(i.id, { onSuccess: () => toast.success('Invitation revoked'), onError: (e) => toast.error(errorText(e, 'Could not revoke')) })
  }

  if (invitations.isLoading) return <Skeleton className="h-32 rounded-xl" />
  const list = invitations.data ?? []
  return (
    <>
      {!list.length ? (
        <Card><EmptyState icon={<Mail />} title="No pending invitations" description="Invite people by email; they join with the role you pick." action={<Button variant="primary" onClick={onInvite}><Plus />Invite people</Button>} /></Card>
      ) : (
        <Card className="divide-y divide-line">
          {list.map((i) => (
            <div key={i.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-[13px]">
              <Mail className="size-4 text-fg-3" />
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{i.email}</div>
                <div className="text-xs text-fg-3">Invited {timeAgo(i.createdAt)}{i.invitedBy && ` by ${i.invitedBy.name}`}</div>
              </div>
              <RoleBadge role={i.role} />
              {i.expired ? <Badge tone="danger">Expired</Badge> : <span className="text-xs text-fg-3">expires {formatDate(i.expiresAt)}</span>}
              <Button size="xs" variant="secondary" onClick={() => newLink(i)} disabled={resend.isPending}><RefreshCw />New link</Button>
              <Button size="xs" variant="ghost" onClick={() => cancel(i)} aria-label={`Revoke ${i.email}`}><Trash2 />Revoke</Button>
            </div>
          ))}
        </Card>
      )}
      <Dialog open={!!link} onOpenChange={(o) => !o && setLink(null)}>
        <DialogContent title="New invite link" description={link ? `For ${link.email}. The previous link no longer works.` : undefined}>
          {link && <CopyLink token={link.token} />}
          <DialogFooter><Button variant="primary" onClick={() => setLink(null)}>Done</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

/* ---------------------------------- Roles --------------------------------- */

function RolesTab({ workspaceId, roles, permissions }: { workspaceId: string; roles: Role[]; permissions: PermissionDef[] }) {
  const can = useCan(workspaceId)
  const canManage = can('member.manage')
  const { update, remove } = useRoleActions(workspaceId)
  const [dialog, setDialog] = useState<RoleDialogState>(null)
  const [deleting, setDeleting] = useState<Role | null>(null)
  const [reassignTo, setReassignTo] = useState<string | null>(null)

  const toggle = (role: Role, key: string) => {
    const next = role.permissions.includes(key) ? role.permissions.filter((k) => k !== key) : [...role.permissions, key]
    update.mutate({ id: role.id, permissions: next }, { onError: (e) => toast.error(errorText(e, 'Could not change the role')) })
  }
  const confirmDelete = () => {
    if (!deleting) return
    remove.mutate(
      { id: deleting.id, reassignTo: deleting.memberCount ? reassignTo ?? undefined : undefined },
      { onSuccess: () => { toast.success(`${deleting.name} deleted`); setDeleting(null) }, onError: (e) => toast.error(errorText(e, 'Could not delete the role')) },
    )
  }
  const groups = [
    { title: 'Workspace', items: permissions.filter((p) => p.scope === 'WORKSPACE') },
    { title: 'Projects', items: permissions.filter((p) => p.scope === 'PROJECT') },
  ]

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] text-fg-2">
          {canManage ? 'Tick a box to change what a role can do. Changes apply straight away.' : 'What each role can do. Ask an admin to change it.'}
          {' '}A project role, set on a project's Members page, replaces the workspace role inside that project.
        </p>
        {canManage && <Button variant="secondary" onClick={() => setDialog({ kind: 'create' })}><Plus />New role</Button>}
      </div>
      <Card className="overflow-x-auto">
        <table className="w-full text-[13px]">
          <thead>
            <tr className="border-b border-line">
              <th className="sticky left-0 z-10 min-w-56 bg-surface px-4 py-3 text-left text-xs font-medium text-fg-3">Permission</th>
              {roles.map((r) => (
                <th key={r.id} className="min-w-28 px-2 py-3 text-center align-bottom">
                  <div className="flex items-center justify-center gap-1">
                    <span className="size-2 rounded-full" style={{ background: r.color }} />
                    <span className="font-semibold">{r.name}</span>
                    {canManage && r.systemKey !== 'owner' && (
                      <Menu>
                        <MenuTrigger asChild><Button variant="ghost" size="icon-xs" aria-label={`${r.name} actions`}><MoreHorizontal /></Button></MenuTrigger>
                        <MenuContent align="end" className="w-40">
                          <MenuItem onSelect={() => setDialog({ kind: 'edit', role: r })}><Pencil />Edit role</MenuItem>
                          {!r.builtIn && <MenuItem danger onSelect={() => { setReassignTo(null); setDeleting(r) }}><Trash2 />Delete role</MenuItem>}
                        </MenuContent>
                      </Menu>
                    )}
                  </div>
                  <div className="mt-0.5 text-[11px] font-normal text-fg-3">{r.memberCount} {r.memberCount === 1 ? 'person' : 'people'}</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {groups.map((g) => [
              <tr key={g.title}><td colSpan={roles.length + 1} className="bg-subtle/60 px-4 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-fg-3">{g.title}</td></tr>,
              ...g.items.map((p) => (
                <tr key={p.key} className="border-b border-line last:border-b-0">
                  <td className="sticky left-0 z-10 bg-surface px-4 py-2">
                    <div className="font-medium">{p.label}</div>
                    {p.description && <div className="text-xs text-fg-3">{p.description}</div>}
                  </td>
                  {roles.map((r) => {
                    const owner = r.systemKey === 'owner'
                    const on = owner || r.permissions.includes(p.key)
                    return (
                      <td key={r.id} className="px-2 text-center">
                        <input
                          type="checkbox" checked={on} disabled={!canManage || owner || update.isPending}
                          onChange={() => toggle(r, p.key)} aria-label={`${r.name}: ${p.label}`}
                          title={owner ? 'The Owner always has every permission' : undefined}
                          className={cn('size-4 accent-[var(--primary)]', canManage && !owner ? 'cursor-pointer' : 'cursor-not-allowed opacity-70')}
                        />
                      </td>
                    )
                  })}
                </tr>
              )),
            ])}
          </tbody>
        </table>
      </Card>
      <RoleDialog state={dialog} onClose={() => setDialog(null)} workspaceId={workspaceId} roles={roles} />
      <Dialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <DialogContent size="sm" title={`Delete ${deleting?.name ?? 'role'}?`}
          description={deleting?.memberCount ? `${deleting.memberCount} ${deleting.memberCount === 1 ? 'person has' : 'people have'} this role. Choose a role to move them to.` : 'Project roles that use it are cleared and its pending invitations are deleted.'}>
          {deleting && deleting.memberCount > 0 && (
            <RolePicker roles={roles.filter((r) => r.id !== deleting.id && r.systemKey !== 'owner')} value={reassignTo} onChange={setReassignTo} />
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDeleting(null)}>Cancel</Button>
            <Button variant="danger" disabled={remove.isPending || (!!deleting?.memberCount && !reassignTo)} onClick={confirmDelete}>Delete role</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

/* ---------------------------------- Page ---------------------------------- */

export function TeamPage() {
  const { workspace } = useShell()
  const ws = workspace?.id
  const can = useCan(ws)
  const roles = useRoles(ws)
  const members = useMembers(ws)
  const canInvite = can('member.invite')
  const [inviting, setInviting] = useState(false)
  const [tab, setTab] = useState('members')
  const invitations = useInvitations(ws, canInvite)

  if (!ws) return null
  const roleList = roles.data?.roles ?? []
  const pending = invitations.data?.length ?? 0

  return (
    <Page
      title="Team"
      description={`${workspace?.name} · ${members.data?.length ?? '…'} people`}
      actions={canInvite && <Button variant="primary" onClick={() => setInviting(true)}><Plus />Invite people</Button>}
    >
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList variant="underline" className="mb-4">
          <TabsTrigger value="members"><Users />Members</TabsTrigger>
          {canInvite && <TabsTrigger value="invitations"><Mail />Invitations{pending > 0 && <Badge className="ml-1">{pending}</Badge>}</TabsTrigger>}
          <TabsTrigger value="roles"><ShieldCheck />Roles & permissions</TabsTrigger>
        </TabsList>
        <TabsContent value="members"><MembersTab workspaceId={ws} roles={roleList} /></TabsContent>
        {canInvite && <TabsContent value="invitations"><InvitationsTab workspaceId={ws} onInvite={() => setInviting(true)} /></TabsContent>}
        <TabsContent value="roles">
          {roles.isLoading ? <Skeleton className="h-96 rounded-xl" /> : <RolesTab workspaceId={ws} roles={roleList} permissions={roles.data?.permissions ?? []} />}
        </TabsContent>
      </Tabs>
      {canInvite && (
        <InviteDialog
          open={inviting}
          onClose={() => setInviting(false)}
          workspaceId={ws}
          roles={roleList}
          canManage={can('member.manage')}
        />
      )}
    </Page>
  )
}
