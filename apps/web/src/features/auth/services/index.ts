// Auth feature — API service implementations matching Milestone 03 specification.
import { apiFetch } from '@/api'
import type {
  RegisterPayload,
  RegisterResponse,
  LoginPayload,
  LoginResponse,
  RefreshResponse,
} from '../types'

/**
 * 01 - Register a new user
 * POST /api/auth/register
 */
export async function registerUser(payload: RegisterPayload): Promise<RegisterResponse> {
  return apiFetch<RegisterResponse>('/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      name: payload.name.trim(),
      email: payload.email.trim(),
      password: payload.password,
    }),
  })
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
