import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { Loader2, Lock } from 'lucide-react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/features/auth'
import { resetPassword } from '../services'
import { getLinkToken } from '../utils/linkToken'
import { AuthCard } from './AuthCard'
import { PasswordStrengthMeter, evaluatePassword } from './PasswordStrengthMeter'

/** Opened from the reset email: choose a new password, then sign in with it. */
export function ResetPasswordForm() {
  const navigate = useNavigate()
  const token = getLinkToken(useLocation().hash)
  const { logout } = useAuth()
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [confirmError, setConfirmError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const weak = password.length < 8 || evaluatePassword(password).score < 2
    const mismatch = password !== confirmPassword
    setPasswordError(weak ? 'Please choose a stronger password, with at least 8 characters' : null)
    setConfirmError(mismatch ? 'Passwords do not match' : null)
    setError(null)
    if (weak || mismatch) return

    setIsSaving(true)
    try {
      await resetPassword(token, password)
      // The reset ended every session, including one in this browser.
      await logout()
      toast.success('Password changed', { description: 'Sign in with your new password.' })
      navigate('/login', { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.')
      setIsSaving(false)
    }
  }

  if (!token) {
    return (
      <AuthCard title="This link is incomplete" description="Open it from the email again, or request a new one.">
        <Button size="lg" className="w-full h-10" asChild>
          <Link to="/login">Back to sign in</Link>
        </Button>
      </AuthCard>
    )
  }

  return (
    <AuthCard title="Choose a new password" description="You'll be signed out on all your devices.">
      {error && (
        <Alert variant="warning" className="text-xs">
          <AlertDescription>
            {error} <Link to="/login">Back to sign in</Link>
          </AlertDescription>
        </Alert>
      )}
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <Label htmlFor="new-password">New password</Label>
          <div className="relative flex items-center w-full">
            <Lock className="absolute left-3 w-4 h-4 text-muted-foreground pointer-events-none" />
            <Input
              id="new-password"
              type="password"
              className="pl-9"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={!!passwordError}
              autoComplete="new-password"
              disabled={isSaving}
              autoFocus
            />
          </div>
          <PasswordStrengthMeter password={password} />
          {passwordError && <p className="text-xs text-destructive mt-1">{passwordError}</p>}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="confirm-new-password">Confirm new password</Label>
          <div className="relative flex items-center w-full">
            <Lock className="absolute left-3 w-4 h-4 text-muted-foreground pointer-events-none" />
            <Input
              id="confirm-new-password"
              type="password"
              className="pl-9"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              aria-invalid={!!confirmError}
              autoComplete="new-password"
              disabled={isSaving}
            />
          </div>
          {confirmError && <p className="text-xs text-destructive mt-1">{confirmError}</p>}
        </div>
        <Button type="submit" size="lg" className="w-full h-10 cursor-pointer" disabled={isSaving}>
          {isSaving && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
          <span>Change password</span>
        </Button>
      </form>
    </AuthCard>
  )
}
