import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth'
import { exchangeGoogleSession } from '../services'
import { AuthCard } from './AuthCard'

/** Where Google sign-in lands: collects the session (from a one-time cookie) and moves on. */
export function GoogleReturn() {
  const navigate = useNavigate()
  const { adoptSession, isLoading } = useAuth()
  const [error, setError] = useState<string | null>(null)
  // The cookie works once, and StrictMode runs effects twice in development.
  const started = useRef(false)

  useEffect(() => {
    // Wait for the stored session's check: if that fails late, it would clear the new session.
    if (isLoading || started.current) return
    started.current = true
    exchangeGoogleSession().then(
      (session) => {
        adoptSession(session)
        navigate(session.next ?? '/dashboard', { replace: true })
      },
      (err) => setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.')
    )
  }, [isLoading, adoptSession, navigate])

  if (error) {
    return (
      <AuthCard title="We couldn't sign you in" description={error}>
        <Button size="lg" className="w-full h-10" asChild>
          <Link to="/login">Back to sign in</Link>
        </Button>
      </AuthCard>
    )
  }

  return (
    <AuthCard title="Signing you in">
      <Loader2 className="mx-auto h-6 w-6 animate-spin text-primary" aria-label="Loading" />
    </AuthCard>
  )
}
