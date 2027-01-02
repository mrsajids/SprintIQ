// Auth feature types — imports shared types from @sprintiq/shared-types
import type {
  AuthUser,
  RegisterPayload,
  RegisterResponse,
  LoginPayload,
  LoginResponse,
  RefreshResponse,
  AuthTokens,
  SignInResult,
  AuthProvidersResponse,
} from '@sprintiq/shared-types'

// Re-export shared types
export type {
  AuthUser,
  RegisterPayload,
  RegisterResponse,
  LoginPayload,
  LoginResponse,
  RefreshResponse,
  AuthTokens,
  SignInResult,
  AuthProvidersResponse,
}

// Local Auth Context type for React state
export interface AuthContextType {
  user: AuthUser | null
  accessToken: string | null
  refreshToken: string | null
  isAuthenticated: boolean
  isLoading: boolean
  error: string | null
  login: (payload: LoginPayload) => Promise<LoginResponse>
  register: (payload: RegisterPayload) => Promise<RegisterResponse>
  /** Starts using a session the API returned (email confirmation, Google). */
  adoptSession: (session: LoginResponse) => void
  logout: () => Promise<void>
  clearError: () => void
}
