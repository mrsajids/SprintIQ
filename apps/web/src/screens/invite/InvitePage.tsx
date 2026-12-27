import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { CircleAlert, MailCheck } from 'lucide-react'
import { ApiError, apiFetch } from '@/api'
import { useAuth } from '@/features/auth'
import { useAcceptInvitation, useInvitationPreview } from '@/features/team'
import { SprintIQLogo } from '@/components/common/SprintIQLogo'
import { Badge, Button, Card, Skeleton } from '@/design/ui'
import { formatDate } from '../common'

/**
 * `/invite/:token`. Works signed out (shows the invitation, links to sign in or sign up and
 * comes back here) and signed in (accepts, switches to the workspace and opens the dashboard).
 */
export function InvitePage() {
  const { token } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const client = useQueryClient()
  const { user, isAuthenticated, isLoading, logout } = useAuth()
  const preview = useInvitationPreview(token)
  const accept = useAcceptInvitation()
  const back = { from: location }

  const join = () =>
    accept.mutate(token!, {
      onSuccess: async ({ workspaceId, workspaceName }) => {
        await apiFetch('/me/preferences', { method: 'PATCH', body: JSON.stringify({ lastWorkspaceId: workspaceId, lastProjectId: null }) })
        await client.invalidateQueries()
        toast.success(`Welcome to ${workspaceName}`)
        navigate('/dashboard', { replace: true })
      },
      onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Could not accept the invitation'),
    })

  const inv = preview.data
  const wrongUser = !!inv && !!user && user.email.toLowerCase() !== inv.email
  const problem = preview.isError
    ? (preview.error instanceof ApiError ? preview.error.message : 'Could not load this invitation.')
    : inv?.accepted ? 'This invitation has already been used.'
    : inv?.expired ? 'This invitation has expired. Ask the person who invited you for a new link.'
    : null

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-10 text-fg">
      <Link to="/" className="mb-8"><SprintIQLogo /></Link>
      <Card className="w-full max-w-md p-6">
        {preview.isLoading || isLoading ? (
          <div className="space-y-3"><Skeleton className="h-6 w-2/3" /><Skeleton className="h-4" /><Skeleton className="h-9" /></div>
        ) : problem ? (
          <div className="text-center">
            <CircleAlert className="mx-auto size-8 text-danger" />
            <h1 className="mt-3 text-lg font-semibold">Invitation unavailable</h1>
            <p className="mt-1 text-[13px] text-fg-2">{problem}</p>
            {inv?.accepted && isAuthenticated && <Button className="mt-5" variant="primary" asChild><Link to="/dashboard">Go to dashboard</Link></Button>}
          </div>
        ) : inv && (
          <div>
            <MailCheck className="size-8 text-primary" />
            <h1 className="mt-3 text-lg font-semibold">Join {inv.workspace.name}</h1>
            <p className="mt-1 text-[13px] text-fg-2">
              {inv.invitedBy ? `${inv.invitedBy.name} invited` : 'You were invited as'} <span className="font-medium text-fg">{inv.email}</span>
              {inv.invitedBy && ' to join as'} <Badge dot={inv.role.color}>{inv.role.name}</Badge>
            </p>
            <p className="mt-1 text-xs text-fg-3">This link works until {formatDate(inv.expiresAt)}.</p>

            {!isAuthenticated ? (
              <div className="mt-6 space-y-2">
                <Button variant="primary" className="w-full" asChild><Link to="/signup" state={{ ...back, email: inv.email }}>Create an account</Link></Button>
                <Button variant="secondary" className="w-full" asChild><Link to="/login" state={back}>I already have an account</Link></Button>
                <p className="pt-1 text-center text-xs text-fg-3">Use {inv.email}. You'll come back here to accept.</p>
              </div>
            ) : wrongUser ? (
              <div className="mt-6 space-y-3">
                <p className="rounded-lg bg-warning-soft px-3 py-2 text-[13px] text-fg">
                  You're signed in as <span className="font-medium">{user!.email}</span>. This invitation is for <span className="font-medium">{inv.email}</span>.
                </p>
                <Button variant="secondary" className="w-full" onClick={() => logout().then(() => navigate('/login', { state: back }))}>Sign in with another account</Button>
              </div>
            ) : (
              <Button variant="primary" className="mt-6 w-full" onClick={join} disabled={accept.isPending}>
                Accept and join {inv.workspace.name}
              </Button>
            )}
          </div>
        )}
      </Card>
    </div>
  )
}
