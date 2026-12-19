import React, { createContext, useContext, useEffect, useState } from 'react'
import { apiRequest, getStoredToken, setStoredToken } from '../lib/api'
import type { AuthResponse, UserProfile } from '../types/api'

interface AuthContextValue {
  user: UserProfile | null
  loading: boolean
  devVerificationCode: string | null
  login: (identifier: string, password: string) => Promise<AuthResponse>
  register: (username: string, email: string, password: string, displayName: string) => Promise<AuthResponse>
  verifyEmail: (email: string, code: string) => Promise<AuthResponse>
  resendVerification: (email: string) => Promise<string | null>
  logout: () => void
  refreshUser: () => Promise<void>
  setUser: React.Dispatch<React.SetStateAction<UserProfile | null>>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null)
  const [loading, setLoading] = useState<boolean>(true)
  const [devVerificationCode, setDevVerificationCode] = useState<string | null>(null)

  const refreshUser = async () => {
    const token = getStoredToken()
    if (!token) {
      setUser(null)
      setLoading(false)
      return
    }
    try {
      const me = await apiRequest<UserProfile>('/auth/me')
      setUser(me)
    } catch {
      setStoredToken(null)
      setUser(null)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void refreshUser()
  }, [])

  const login = async (identifier: string, password: string) => {
    const res = await apiRequest<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password }),
    })
    setStoredToken(res.access_token)
    setUser(res.user)
    setDevVerificationCode(res.dev_verification_code || null)
    return res
  }

  const register = async (username: string, email: string, password: string, displayName: string) => {
    const res = await apiRequest<AuthResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ username, email, password, display_name: displayName }),
    })
    setStoredToken(res.access_token)
    setUser(res.user)
    setDevVerificationCode(res.dev_verification_code || null)
    return res
  }

  const verifyEmail = async (email: string, code: string) => {
    const res = await apiRequest<AuthResponse>('/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ email, code }),
    })
    setStoredToken(res.access_token)
    setUser(res.user)
    setDevVerificationCode(null)
    return res
  }

  const resendVerification = async (email: string) => {
    const res = await apiRequest<{ email_verified: boolean; dev_verification_code?: string | null }>(
      '/auth/resend-verification',
      {
        method: 'POST',
        body: JSON.stringify({ email }),
      }
    )
    const code = res.dev_verification_code || null
    setDevVerificationCode(code)
    return code
  }

  const logout = () => {
    setStoredToken(null)
    setUser(null)
    setDevVerificationCode(null)
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        devVerificationCode,
        login,
        register,
        verifyEmail,
        resendVerification,
        logout,
        refreshUser,
        setUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
