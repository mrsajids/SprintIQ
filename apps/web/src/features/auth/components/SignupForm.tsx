import React, { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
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
import { SprintIQLogo } from '@/components/common/SprintIQLogo'
import { PasswordStrengthMeter, evaluatePassword } from './PasswordStrengthMeter'
import { GoogleSignIn } from './GoogleSignIn'
import { CheckInboxCard } from './CheckInboxCard'
import { getReturnPath } from '../utils/returnPath'
import { useAuth } from '@/features/auth'
import { ApiError } from '@/api'
import { toast } from 'sonner'
import { Eye, EyeOff, Mail, Lock, User, Loader2 } from 'lucide-react'

export function SignupForm() {
  // Coming from an invite link: prefill its email and go back there afterwards.
  const location = useLocation()
  const inviteState = location.state as { from?: { pathname?: string }; email?: string } | null
  const returnPath = getReturnPath(inviteState)
  const { register } = useAuth()

  // Form Fields
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState(inviteState?.email ?? '')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  // Visibility Toggles
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)

  // Validation States (Inline)
  const [nameError, setNameError] = useState<string | null>(null)
  const [emailError, setEmailError] = useState<string | null>(null)
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [confirmPasswordError, setConfirmPasswordError] = useState<string | null>(null)

  // The address a confirmation link was sent to, once the form is submitted
  const [sentTo, setSentTo] = useState<string | null>(null)

  const [isLoading, setIsLoading] = useState(false)

  const validateForm = () => {
    let isValid = true
    setNameError(null)
    setEmailError(null)
    setPasswordError(null)
    setConfirmPasswordError(null)

    // Full Name Validation (Inline)
    if (!fullName.trim()) {
      setNameError('Full name is required')
      isValid = false
    } else if (fullName.trim().length < 2) {
      setNameError('Please enter your full name')
      isValid = false
    }

    // Email Validation (Inline)
    if (!email.trim()) {
      setEmailError('Work email is required')
      isValid = false
    } else {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
      if (!emailRegex.test(email.trim())) {
        setEmailError('Please enter a valid work email')
        isValid = false
      }
    }

    // Password Validation (Inline)
    const strength = evaluatePassword(password)
    if (!password) {
      setPasswordError('Password is required')
      isValid = false
    } else if (strength.score < 2) {
      setPasswordError('Please choose a stronger password')
      isValid = false
    }

    // Confirm Password Validation (Inline)
    if (!confirmPassword) {
      setConfirmPasswordError('Please confirm your password')
      isValid = false
    } else if (password !== confirmPassword) {
      setConfirmPasswordError('Passwords do not match')
      isValid = false
    }

    return isValid
  }

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!validateForm()) return

    setIsLoading(true)

    try {
      await register({ name: fullName.trim(), email: email.trim(), password, next: returnPath })
      setSentTo(email.trim())
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to register account. Please try again.'

      toast.error(err instanceof ApiError && err.status === 503 ? 'Email not sent' : 'Registration Failed', {
        description: message,
      })
    } finally {
      setIsLoading(false)
    }
  }

  const isFormDisabled = isLoading

  if (sentTo) {
    return (
      <CheckInboxCard
        email={sentTo}
        onResend={() => register({ name: fullName.trim(), email: sentTo, password, next: returnPath })}
        onChangeEmail={() => setSentTo(null)}
      />
    )
  }

  return (
    <Card className="border border-border/80 shadow-lg shadow-black/5 dark:shadow-black/30 backdrop-blur-xs">
      <CardHeader className="space-y-3 pb-4 text-center">
        {/* Logo & Product Name */}
        <div className="flex justify-center">
          <SprintIQLogo size="md" linkTo="/" />
        </div>

        <div className="space-y-1">
          <CardTitle className="text-2xl font-bold tracking-tight">
            Create your account
          </CardTitle>
          <CardDescription className="text-sm">
            Start building better with your team.
          </CardDescription>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <GoogleSignIn next={returnPath} label="or sign up with email" disabled={isLoading} />

        {/* Signup Form */}
        <form onSubmit={handleSignupSubmit} className="space-y-4" noValidate>
          {/* Full Name with Inline Validation */}
          <div className="space-y-1.5">
            <Label htmlFor="signup-name">
              Full name
            </Label>
            <div className="relative flex items-center w-full">
              <User className="absolute left-3 w-4 h-4 text-muted-foreground pointer-events-none" />
              <Input
                id="signup-name"
                type="text"
                placeholder="Alex Rivera"
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value)
                  if (nameError) setNameError(null)
                }}
                className="pl-9"
                aria-invalid={!!nameError}
                autoComplete="name"
                disabled={isFormDisabled}
                autoFocus
              />
            </div>
            {nameError && (
              <p className="text-xs text-destructive mt-1 animate-in fade-in-50">
                {nameError}
              </p>
            )}
          </div>

          {/* Work Email with Inline Validation */}
          <div className="space-y-1.5">
            <Label htmlFor="signup-email">
              Work email
            </Label>
            <div className="relative flex items-center w-full">
              <Mail className="absolute left-3 w-4 h-4 text-muted-foreground pointer-events-none" />
              <Input
                id="signup-email"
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
              />
            </div>
            {emailError && (
              <p className="text-xs text-destructive mt-1 animate-in fade-in-50">
                {emailError}
              </p>
            )}
          </div>

          {/* Password with Inline Validation & Strength Meter */}
          <div className="space-y-1.5">
            <Label htmlFor="signup-password">
              Password
            </Label>
            <div className="relative flex items-center w-full">
              <Lock className="absolute left-3 w-4 h-4 text-muted-foreground pointer-events-none" />
              <Input
                id="signup-password"
                type={showPassword ? 'text' : 'password'}
                placeholder="Create a strong password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value)
                  if (passwordError) setPasswordError(null)
                }}
                className="pl-9 pr-9"
                aria-invalid={!!passwordError}
                autoComplete="new-password"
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
            {/* Dynamic Password Strength Meter */}
            <PasswordStrengthMeter password={password} />
            {passwordError && (
              <p className="text-xs text-destructive mt-1 animate-in fade-in-50">
                {passwordError}
              </p>
            )}
          </div>

          {/* Confirm Password with Inline Validation */}
          <div className="space-y-1.5">
            <Label htmlFor="signup-confirm-password">
              Confirm password
            </Label>
            <div className="relative flex items-center w-full">
              <Lock className="absolute left-3 w-4 h-4 text-muted-foreground pointer-events-none" />
              <Input
                id="signup-confirm-password"
                type={showConfirmPassword ? 'text' : 'password'}
                placeholder="Confirm your password"
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value)
                  if (confirmPasswordError) setConfirmPasswordError(null)
                }}
                className="pl-9 pr-9"
                aria-invalid={!!confirmPasswordError}
                autoComplete="new-password"
                disabled={isFormDisabled}
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                className="absolute right-3 text-muted-foreground hover:text-foreground focus:outline-none p-0.5 transition-colors cursor-pointer"
                aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                tabIndex={-1}
              >
                {showConfirmPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
            {confirmPasswordError && (
              <p className="text-xs text-destructive mt-1 animate-in fade-in-50">
                {confirmPasswordError}
              </p>
            )}
          </div>

          {/* Primary CTA */}
          <Button
            type="submit"
            size="lg"
            className="w-full h-10 text-sm font-semibold tracking-wide shadow-md shadow-primary/20 hover:shadow-primary/30 transition-all mt-2 cursor-pointer"
            disabled={isFormDisabled}
          >
            {isLoading && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
            <span>Create account</span>
          </Button>
        </form>
      </CardContent>

      <CardFooter className="flex justify-center border-t border-border/50 pt-4 pb-4 text-xs text-muted-foreground">
        <span>Already have an account?</span>
        <Link
          to="/login"
          state={inviteState}
          className="ml-1.5 font-semibold text-primary hover:text-primary/80 transition-colors focus:outline-none focus:underline"
        >
          Sign in
        </Link>
      </CardFooter>
    </Card>
  )
}
