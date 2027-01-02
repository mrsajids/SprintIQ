// Auth feature — API service implementations matching Milestone 03 specification.
import { API_BASE_URL, apiFetch } from '@/api'
import type {
  RegisterPayload,
  RegisterResponse,
  LoginPayload,
  LoginResponse,
  RefreshResponse,
  SignInResult,
  AuthProvidersResponse,
} from '../types'

/**
 * 01 - Start signing up; the account is created once the emailed link is used
 * POST /api/auth/register
 */
export async function registerUser(payload: RegisterPayload): Promise<RegisterResponse> {
  return apiFetch<RegisterResponse>('/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      name: payload.name.trim(),
      email: payload.email.trim(),
      password: payload.password,
      next: payload.next,
    }),
  })
}

/** Create the account from a confirmation link. POST /api/auth/verify-email */
export async function verifyEmail(token: string): Promise<SignInResult> {
  return apiFetch<SignInResult>('/auth/verify-email', { method: 'POST', body: JSON.stringify({ token }) })
}

/** Email a reset link, if the address has an account. POST /api/auth/forgot-password */
export async function requestPasswordReset(email: string): Promise<{ message: string }> {
  return apiFetch<{ message: string }>('/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email: email.trim() }),
  })
}

/** Set a new password from a reset link. POST /api/auth/reset-password */
export async function resetPassword(token: string, password: string): Promise<{ message: string }> {
  return apiFetch<{ message: string }>('/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify({ token, password }),
  })
}

/** Which sign-in providers this server is set up for. GET /api/auth/providers */
export async function getAuthProviders(): Promise<AuthProvidersResponse> {
  return apiFetch<AuthProvidersResponse>('/auth/providers')
}

/** Where the browser goes to sign in with Google; it ends at /auth/google in this app. */
export function googleSignInUrl(next: string): string {
  return `${API_BASE_URL}/auth/google?next=${encodeURIComponent(next)}`
}

/** Collect the session after Google redirects back. POST /api/auth/google/exchange */
export async function exchangeGoogleSession(): Promise<SignInResult> {
  return apiFetch<SignInResult>('/auth/google/exchange', { method: 'POST' })
}

/**
 * 02 - Login user and retrieve access + refresh tokens
 * POST /api/auth/login
 */
export async function loginUser(payload: LoginPayload): Promise<LoginResponse> {
  return apiFetch<LoginResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      email: payload.email.trim(),
      password: payload.password,
    }),
  })
}

/**
 * 04 - Check the stored session against the API with any signed-in request.
 * GET /api/me/preferences (apiFetch refreshes an expired token or signs out)
 */
export async function verifySession(): Promise<void> {
  await apiFetch<unknown>('/me/preferences', { method: 'GET' })
}

/**
 * 05 - Refresh Access Token using Refresh Token
 * POST /api/auth/refresh
 */
export async function refreshAccessToken(refreshToken: string): Promise<RefreshResponse> {
  return apiFetch<RefreshResponse>('/auth/refresh', {
    method: 'POST',
    body: JSON.stringify({ refreshToken }),
  })
}

/**
 * 06 - Logout and invalidate Refresh Token in Redis
 * POST /api/auth/logout
 */
export async function logoutUser(refreshToken: string): Promise<{ message: string }> {
  return apiFetch<{ message: string }>('/auth/logout', {
    method: 'POST',
    body: JSON.stringify({ refreshToken }),
  })
}
