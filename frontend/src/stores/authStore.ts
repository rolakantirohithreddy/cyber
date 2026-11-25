import { create } from 'zustand'
import { getProfileApi, loginApi } from '@/services/api/auth'
import type { User } from '@/services/api/types'

interface AuthState {
  token: string | null
  user: User | null
  isLoading: boolean
  error: string | null
  login: (email: string, pass: string) => Promise<void>
  logout: () => void
  checkAuth: () => Promise<void>
}

export const useAuthStore = create<AuthState>((set) => ({
  token: localStorage.getItem('kronos-token'),
  user: (() => {
    try {
      const saved = localStorage.getItem('kronos-user')
      return saved ? JSON.parse(saved) : null
    } catch {
      return null
    }
  })(),
  isLoading: false,
  error: null,

  login: async (email: string, pass: string) => {
    set({ isLoading: true, error: null })
    try {
      const res = await loginApi(email, pass)
      localStorage.setItem('kronos-token', res.access_token)
      
      // Fetch full profile
      const profile = await getProfileApi()
      localStorage.setItem('kronos-user', JSON.stringify(profile))

      set({
        token: res.access_token,
        user: profile,
        isLoading: false,
        error: null,
      })
    } catch (err: any) {
      set({
        isLoading: false,
        error: err.message || 'Login failed',
      })
      throw err
    }
  },

  logout: () => {
    try {
      localStorage.removeItem('kronos-token')
      localStorage.removeItem('kronos-user')
    } catch {}
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('kronos:logout'))
    }
    set({ token: null, user: null, isLoading: false, error: null })
  },

  checkAuth: async () => {
    const token = localStorage.getItem('kronos-token')
    if (!token) {
      set({ token: null, user: null, isLoading: false })
      return
    }

    set({ isLoading: true })
    try {
      const profile = await getProfileApi()
      localStorage.setItem('kronos-user', JSON.stringify(profile))
      set({ user: profile, token, isLoading: false, error: null })
    } catch {
      try {
        localStorage.removeItem('kronos-token')
        localStorage.removeItem('kronos-user')
      } catch {}
      set({ token: null, user: null, isLoading: false })
    }
  },
}))

// Listen for global auth-expired event from axios interceptor
if (typeof window !== 'undefined') {
  window.addEventListener('kronos:auth-expired', () => {
    useAuthStore.getState().logout()
  })
}
