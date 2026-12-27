/* eslint-disable react-refresh/only-export-components */
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Check, ChevronDown, Copy, Link2 } from 'lucide-react'
import { ApiError } from '@/api'
import { Button, Dialog, DialogContent, DialogFooter, Field, Input, Picker, Textarea } from '@/design/ui'
import { inviteLink, useInvitationActions, useRoleActions, type Role } from '@/features/team'

const errorText = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback)

/** A read-only link with a copy button. */
export function CopyLink({ token }: { token: string }) {
  const [copied, setCopied] = useState(false)
  const url = inviteLink(token)
  const copy = async () => {
    await navigator.clipboard.writeText(url)
    setCopied(true)
    toast.success('Invite link copied')
  }
  return (
    <div className="flex items-center gap-2">
      <Input readOnly value={url} icon={<Link2 />} onFocus={(e) => e.currentTarget.select()} aria-label="Invite link" />
      <Button variant="secondary" onClick={copy}>{copied ? <Check /> : <Copy />}{copied ? 'Copied' : 'Copy'}</Button>
    </div>
  )
}

/** Roles the current user may invite with: Member and Viewer, or any non-owner role with member.manage. */
export const invitableRoles = (roles: Role[], canManage: boolean) =>
  roles.filter((r) => r.systemKey !== 'owner' && (canManage || r.systemKey === 'member' || r.systemKey === 'viewer'))

export function RolePicker({ roles, value, onChange, disabled }: { roles: Role[]; value: string | null; onChange: (id: string) => void; disabled?: boolean }) {
  const current = roles.find((r) => r.id === value)
  return (
    <Picker
      items={roles.map((r) => ({ value: r.id, label: r.name, icon: <span className="size-2 rounded-full" style={{ background: r.color }} />, hint: r.description ?? undefined }))}
      value={value}
      onChange={onChange}
      placeholder="Find a role…"
    >
      <Button variant="secondary" size="sm" disabled={disabled} className="justify-between">
        <span className="flex items-center gap-1.5">
          {current && <span className="size-2 rounded-full" style={{ background: current.color }} />}
          {current?.name ?? 'Choose a role'}
        </span>
        <ChevronDown className="text-fg-3" />
      </Button>
    </Picker>
  )
}

/* ---------------------------------- Invite --------------------------------- */

export function InviteDialog({ open, onClose, workspaceId, roles, canManage }: {
  open: boolean
  onClose: () => void
  workspaceId: string
  roles: Role[]
  canManage: boolean
}) {
  const choices = invitableRoles(roles, canManage)
  const memberRole = choices.find((r) => r.systemKey === 'member')
  const [email, setEmail] = useState('')
  const [roleId, setRoleId] = useState<string | null>(null)
  const [token, setToken] = useState<string | null>(null)
  const { create } = useInvitationActions(workspaceId)

  const close = () => {
    setEmail('')
    setRoleId(null)
    setToken(null)
    onClose()
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    create.mutate(
      { email: email.trim(), roleId: roleId ?? memberRole?.id },
      { onSuccess: (r) => setToken(r.token), onError: (err) => toast.error(errorText(err, 'Could not create the invitation')) },
    )
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent title="Invite people" description={token ? undefined : 'They join with the role you choose. Links last 7 days.'}>
        {token ? (
          <div className="space-y-3">
            <p className="text-[13px] text-fg-2">
              Send this link to <span className="font-medium text-fg">{email.trim().toLowerCase()}</span>. Email delivery comes later, so copy it for now. It is shown only once; you can make a new one from the Invitations tab.
            </p>
            <CopyLink token={token} />
            <DialogFooter>
              <Button variant="ghost" onClick={() => { setEmail(''); setToken(null) }}>Invite someone else</Button>
              <Button variant="primary" onClick={close}>Done</Button>
            </DialogFooter>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <Field label="Email" htmlFor="invite-email">
              <Input id="invite-email" type="email" required autoFocus placeholder="name@company.com" value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <Field label="Role" hint={canManage ? undefined : 'You can invite people as Member or Viewer.'}>
              <RolePicker roles={choices} value={roleId ?? memberRole?.id ?? null} onChange={setRoleId} />
            </Field>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={close}>Cancel</Button>
              <Button type="submit" variant="primary" disabled={!email.trim() || create.isPending}>Create invite link</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}

/* ----------------------------------- Role ---------------------------------- */

const COLORS = ['#6366f1', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#a855f7', '#64748b']

export type RoleDialogState = { kind: 'create' } | { kind: 'edit'; role: Role } | null

export function RoleDialog({ state, onClose, workspaceId, roles }: { state: RoleDialogState; onClose: () => void; workspaceId: string; roles: Role[] }) {
  return (
    <Dialog open={!!state} onOpenChange={(o) => !o && onClose()}>
      {state && (
        <DialogContent title={state.kind === 'create' ? 'New role' : `Edit ${state.role.name}`}>
          <RoleForm key={state.kind === 'edit' ? state.role.id : 'new'} state={state} onClose={onClose} workspaceId={workspaceId} roles={roles} />
        </DialogContent>
      )}
    </Dialog>
  )
}

function RoleForm({ state, onClose, workspaceId, roles }: { state: NonNullable<RoleDialogState>; onClose: () => void; workspaceId: string; roles: Role[] }) {
  const editing = state.kind === 'edit' ? state.role : null
  const [name, setName] = useState(editing?.name ?? '')
  const [description, setDescription] = useState(editing?.description ?? '')
  const [color, setColor] = useState(editing?.color ?? COLORS[2])
  const [copyFrom, setCopyFrom] = useState<string | null>(roles.find((r) => r.systemKey === 'member')?.id ?? null)
  const { create, update } = useRoleActions(workspaceId)
  const pending = create.isPending || update.isPending

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const onError = (err: unknown) => toast.error(errorText(err, 'Could not save the role'))
    const fields = { name: name.trim(), description: description.trim() || null, color }
    if (editing) {
      update.mutate({ id: editing.id, ...fields }, { onSuccess: () => { toast.success('Role saved'); onClose() }, onError })
    } else {
      const permissions = roles.find((r) => r.id === copyFrom)?.permissions ?? []
      create.mutate({ ...fields, permissions }, { onSuccess: (r) => { toast.success(`${r.name} created`); onClose() }, onError })
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Name" htmlFor="role-name">
        <Input id="role-name" required autoFocus maxLength={40} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. QA, Contractor" />
      </Field>
      <Field label="Description" htmlFor="role-desc">
        <Textarea id="role-desc" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What this role is for" />
      </Field>
      <Field label="Colour">
        <div className="flex gap-2" role="radiogroup" aria-label="Colour">
          {COLORS.map((c) => (
            <button key={c} type="button" role="radio" aria-checked={color === c} aria-label={c} onClick={() => setColor(c)}
              className="flex size-6 items-center justify-center rounded-full ring-offset-2 ring-offset-surface focus-visible:ring-2 focus-visible:ring-primary"
              style={{ background: c }}>
              {color === c && <Check className="size-3.5 text-white" />}
            </button>
          ))}
        </div>
      </Field>
      {!editing && (
        <Field label="Start with the permissions of" hint="You can change them in the grid afterwards.">
          <RolePicker roles={roles.filter((r) => r.systemKey !== 'owner')} value={copyFrom} onChange={setCopyFrom} />
        </Field>
      )}
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={!name.trim() || pending}>{editing ? 'Save' : 'Create role'}</Button>
      </DialogFooter>
    </form>
  )
}
