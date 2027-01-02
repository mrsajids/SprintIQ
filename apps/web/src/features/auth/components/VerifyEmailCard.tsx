import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth'
import { verifyEmail } from '../services'
import { getLinkToken } from '../utils/linkToken'
import { AuthCard } from './AuthCard'

/**
 * Opened from the confirmation email. It waits for a click because mail scanners
 * open links too, and would otherwise use up the single-use token.
 */
export function VerifyEmailCard() {
  const navigate = useNavigate()
  const token = getLinkToken(useLocation().hash)
  const { adoptSession, isLoading } = useAuth()
  const [isConfirming, setIsConfirming] = useState(false)
  const [error, setError] = useState<string | null>(
    token ? null : 'This link is incomplete. Open it from the email again.'
  )

  const confirm = async () => {
    setIsConfirming(true)
    try {
      const session = await verifyEmail(token)
      adoptSession(session)
      toast.success(`Welcome to SprintIQ, ${session.user.name}!`)
      navigate(session.next ?? '/dashboard', { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.')
      setIsConfirming(false)
    }
  }

  if (error) {
    return (
      <AuthCard title="We couldn't confirm your email" description={error}>
        <Button size="lg" className="w-full h-10" asChild>
          <Link to="/login">Sign in</Link>
        </Button>
        <Button variant="outline" size="lg" className="w-full h-10" asChild>
          <Link to="/signup">Sign up again</Link>
        </Button>
      </AuthCard>
    )
  }

  return (
    <AuthCard title="Confirm your email" description="One click and your account is ready.">
      <Button size="lg" className="w-full h-10 cursor-pointer" onClick={confirm} disabled={isConfirming || isLoading}>
        {isConfirming && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
        <span>Confirm and continue</span>
      </Button>
    </AuthCard>
  )
}
