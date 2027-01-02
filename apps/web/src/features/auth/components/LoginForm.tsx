import React, { useState } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { SprintIQLogo } from '@/components/common/SprintIQLogo'
import { ForgotPasswordDialog } from './ForgotPasswordDialog'
import { GoogleSignIn } from './GoogleSignIn'
import { getReturnPath } from '../utils/returnPath'
import { useAuth } from '@/features/auth'
import { ApiError } from '@/api'
import { toast } from 'sonner'
import { Eye, EyeOff, Mail, Lock, Loader2 } from 'lucide-react'

// Why a Google sign-in came back here (set by the API as ?error=).
const GOOGLE_ERRORS: Record<string, string> = {
  google_cancelled: 'Google sign-in was cancelled.',
  google_unverified: "Google hasn't verified that email address, so it can't be used to sign in.",
  google_conflict: 'That email is already linked to a different Google account.',
  google_unavailable: "Google sign-in isn't set up on this server.",
  google_failed: "Google sign-in didn't work. Please try again.",
}

export function LoginForm() {
  const navigate = useNavigate()
  const location = useLocation()
  const { login } = useAuth()
  const returnPath = getReturnPath(location.state)

  // Form State
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [rememberMe, setRememberMe] = useState(true)
  const [showPassword, setShowPassword] = useState(false)

  // Validation States (Inline)
  const [emailError, setEmailError] = useState<string | null>(null)
  const [passwordError, setPasswordError] = useState<string | null>(null)

  // Persistent System Warning (shadcn Alert)
  const [systemAlert, setSystemAlert] = useState<string | null>(() => {
    const error = new URLSearchParams(location.search).get('error')
    return error && (GOOGLE_ERRORS[error] ?? GOOGLE_ERRORS.google_failed)
  })

  const [isEmailLoading, setIsEmailLoading] = useState(false)

  // Forgot Password Dialog
  const [forgotPasswordOpen, setForgotPasswordOpen] = useState(false)

  const validateForm = () => {
    let isValid = true
    setEmailError(null)
    setPasswordError(null)
    setSystemAlert(null)

    if (!email.trim()) {
      setEmailError('Email is required')
      isValid = false
    } else {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
      if (!emailRegex.test(email.trim())) {
        setEmailError('Please enter a valid work email')
        isValid = false
      }
    }

    if (!password) {
      setPasswordError('Password is required')
      isValid = false
    }

    return isValid
  }

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!validateForm()) return

    setIsEmailLoading(true)
    setSystemAlert(null)

    try {
      const res = await login({ email: email.trim(), password })
      toast.success(`Welcome back, ${res.user.name}!`, {
        description: 'Redirecting to your SprintIQ workspace...',
      })

      setTimeout(() => {
        navigate(returnPath, { replace: true })
      }, 600)
    } catch (err) {
      if (err instanceof ApiError && err.data?.code === 'EMAIL_NOT_CONFIRMED') {
        setSystemAlert(err.message)
        return
      }
      const message =
        err instanceof Error ? err.message : 'Invalid email or password. Please try again.'
      toast.error(err instanceof ApiError && err.status === 503 ? 'Email not sent' : 'Authentication Failed', {
        description: message,
      })
    } finally {
      setIsEmailLoading(false)
    }
  }

  const isFormDisabled = isEmailLoading

  return (
    <>
      <Card className="border border-border/80 shadow-lg shadow-black/5 dark:shadow-black/30 backdrop-blur-xs">
        <CardHeader className="space-y-3 pb-4 text-center">
          {/* Logo & Product Name */}
          <div className="flex justify-center">
            <SprintIQLogo size="md" linkTo="/" />
          </div>

          <div className="space-y-1">
            <CardTitle className="text-2xl font-bold tracking-tight">
              Welcome back
            </CardTitle>
            <CardDescription className="text-sm">
              Sign in to continue to your workspace.
            </CardDescription>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {/* Persistent System Warning (shadcn Alert) */}
          {systemAlert && (
            <Alert variant="warning" className="animate-in fade-in-50 duration-200 text-xs">
              <AlertDescription>{systemAlert}</AlertDescription>
            </Alert>
          )}

          <GoogleSignIn next={returnPath} label="or continue with email" disabled={isEmailLoading} />

          {/* Email + Password Form */}
          <form onSubmit={handleEmailSubmit} className="space-y-4" noValidate>
            {/* Email Field with Inline Validation */}
            <div className="space-y-1.5">
              <Label htmlFor="login-email">
                Email
              </Label>
              <div className="relative flex items-center w-full">
                <Mail className="absolute left-3 w-4 h-4 text-muted-foreground pointer-events-none" />
                <Input
                  id="login-email"
                  type="email"
                  placeholder="you@company.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value)
                    if (emailError) setEmailError(null)
                  }}
                  className="pl-9"
                  aria-invalid={!!emailError}
                  autoComplete="email"
                  disabled={isFormDisabled}
                  autoFocus
                />
              </div>
              {emailError && (
                <p className="text-xs text-destructive mt-1 animate-in fade-in-50">
                  {emailError}
                </p>
              )}
            </div>

            {/* Password Field with Inline Validation */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="login-password">
                  Password
                </Label>
                <button
                  type="button"
                  onClick={() => setForgotPasswordOpen(true)}
                  className="text-xs font-medium text-primary hover:text-primary/80 transition-colors focus:outline-none focus:underline cursor-pointer"
                  disabled={isFormDisabled}
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative flex items-center w-full">
                <Lock className="absolute left-3 w-4 h-4 text-muted-foreground pointer-events-none" />
                <Input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value)
                    if (passwordError) setPasswordError(null)
                  }}
                  className="pl-9 pr-9"
                  aria-invalid={!!passwordError}
                  autoComplete="current-password"
                  disabled={isFormDisabled}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 text-muted-foreground hover:text-foreground focus:outline-none p-0.5 transition-colors cursor-pointer"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  tabIndex={-1}
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
              {passwordError && (
                <p className="text-xs text-destructive mt-1 animate-in fade-in-50">
                  {passwordError}
                </p>
              )}
            </div>

            {/* Remember Me Checkbox */}
            <div className="flex items-center space-x-2 pt-0.5">
              <Checkbox
                id="remember-me"
                checked={rememberMe}
                onCheckedChange={(checked) => setRememberMe(checked === true)}
                disabled={isFormDisabled}
              />
              <label
                htmlFor="remember-me"
                className="text-xs text-muted-foreground cursor-pointer select-none"
              >
                Remember me for 30 days
              </label>
            </div>

            {/* Primary CTA */}
            <Button
              type="submit"
              size="lg"
              className="w-full h-10 text-sm font-semibold tracking-wide shadow-md shadow-primary/20 hover:shadow-primary/30 transition-all cursor-pointer"
              disabled={isFormDisabled}
            >
              {isEmailLoading && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
              <span>Sign in</span>
            </Button>
          </form>
        </CardContent>

        <CardFooter className="flex justify-center border-t border-border/50 pt-4 pb-4 text-xs text-muted-foreground">
          <span>Don't have an account?</span>
          <Link
            to="/signup"
            state={location.state}
            className="ml-1.5 font-semibold text-primary hover:text-primary/80 transition-colors focus:outline-none focus:underline"
          >
            Create account
          </Link>
        </CardFooter>
      </Card>

      {/* Forgot Password Dialog */}
      <ForgotPasswordDialog
        open={forgotPasswordOpen}
        onOpenChange={setForgotPasswordOpen}
        initialEmail={email}
      />
    </>
  )
}
