/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type {
  AuthUser,
  AuthContextType,
  LoginPayload,
  RegisterPayload,
  LoginResponse,
  RegisterResponse,
} from '../types'
import {
  loginUser,
  registerUser,
  logoutUser,
  verifySession,
} from '../services'
import {
  getStoredAccessToken,
  getStoredRefreshToken,
  getStoredUser,
  saveAuthSession,
  clearAuthSession,
} from '../utils/token'

const AuthContext = createContext<AuthContextType | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [user, setUser] = useState<AuthUser | null>(() => getStoredUser())
  const [accessToken, setAccessToken] = useState<string | null>(() => getStoredAccessToken())
  const [refreshToken, setRefreshToken] = useState<string | null>(() => getStoredRefreshToken())
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const clearError = useCallback(() => setError(null), [])

  // Initialize and verify session on load
  useEffect(() => {
    async function initSession() {
      const storedAccess = getStoredAccessToken()
      const storedRefresh = getStoredRefreshToken()
      const storedUser = getStoredUser()

      if (storedAccess && storedUser) {
        setUser(storedUser)
        setAccessToken(storedAccess)
        setRefreshToken(storedRefresh)

        // Check the stored token with a signed-in request.
        try {
          await verifySession()
        } catch {
          // apiFetch automatically handles 401 refresh or triggers 'auth:unauthorized'
        }
      } else {
        clearAuthSession()
        setUser(null)
        setAccessToken(null)
        setRefreshToken(null)
      }
      setIsLoading(false)
    }

    initSession()

    // Listen for global unauthorized events from apiFetch
    const handleUnauthorized = () => {
      clearAuthSession()
      setUser(null)
      setAccessToken(null)
      setRefreshToken(null)
    }

    window.addEventListener('auth:unauthorized', handleUnauthorized)
    return () => window.removeEventListener('auth:unauthorized', handleUnauthorized)
  }, [])

  const adoptSession = useCallback((session: LoginResponse) => {
    // Data cached for whoever was signed in before must not show up for this user.
    queryClient.clear()
    saveAuthSession(session.user, session.accessToken, session.refreshToken)
    setUser(session.user)
    setAccessToken(session.accessToken)
    setRefreshToken(session.refreshToken)
  }, [queryClient])

  // Login handler
  const login = useCallback(async (payload: LoginPayload): Promise<LoginResponse> => {
    setError(null)
    try {
      const res = await loginUser(payload)
      adoptSession(res)
      return res
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Login failed. Please check credentials.'
      setError(message)
      throw err
    }
  }, [adoptSession])

  // Register handler. Nobody is signed in until the email is confirmed.
  const register = useCallback(async (payload: RegisterPayload): Promise<RegisterResponse> => {
    setError(null)
    try {
      return await registerUser(payload)
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Registration failed.'
      setError(message)
      throw err
    }
  }, [])

  // Logout handler
  const logout = useCallback(async (): Promise<void> => {
    const currentRefresh = refreshToken || getStoredRefreshToken()
    if (currentRefresh) {
      try {
        await logoutUser(currentRefresh)
      } catch {
        // Ignore backend logout error if already expired
      }
    }
    clearAuthSession()
    setUser(null)
    setAccessToken(null)
    setRefreshToken(null)
  }, [refreshToken])

  const value: AuthContextType = {
    user,
    accessToken,
    refreshToken,
    isAuthenticated: !!user && !!accessToken,
    isLoading,
    error,
    login,
    register,
    adoptSession,
    logout,
    clearError,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
