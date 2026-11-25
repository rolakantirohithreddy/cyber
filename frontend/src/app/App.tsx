import React, { useEffect } from 'react'
import { BrowserRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AppRoutes } from './routes'
import { useAuthStore } from '@/stores/authStore'
import { useThemeStore } from '@/stores/themeStore'
import { useNotificationStore } from '@/stores/notificationStore'
import { realtimeManager } from '@/services/realtime/eventManager'
import { X, CheckCircle2, AlertTriangle, AlertCircle, Info } from 'lucide-react'
import { cn } from '@/utils/cn'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
      staleTime: 5000,
    },
  },
})

export const App: React.FC = () => {
  const { token, checkAuth } = useAuthStore()
  const { theme, setResolvedTheme } = useThemeStore()
  const { toasts, removeToast } = useNotificationStore()

  // Initialize Auth
  useEffect(() => {
    if (token) {
      checkAuth()
    }
  }, [token, checkAuth])

  // Initialize Real-time SSE Connection
  useEffect(() => {
    if (token) {
      realtimeManager.connect()
    } else {
      realtimeManager.disconnect()
    }
    return () => {
      realtimeManager.disconnect()
    }
  }, [token])

  // Manage Theme (dark / light / system)
  useEffect(() => {
    const root = document.documentElement
    if (theme === 'system') {
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
      const applySystem = () => {
        const isDark = mediaQuery.matches
        setResolvedTheme(isDark ? 'dark' : 'light')
        root.classList.toggle('dark', isDark)
        root.classList.toggle('light', !isDark)
      }
      applySystem()
      mediaQuery.addEventListener('change', applySystem)
      return () => mediaQuery.removeEventListener('change', applySystem)
    } else {
      setResolvedTheme(theme)
      root.classList.toggle('dark', theme === 'dark')
      root.classList.toggle('light', theme === 'light')
    }
  }, [theme, setResolvedTheme])

  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AppRoutes />

        {/* Global Toast Notification Container */}
        <div className="fixed top-5 right-5 z-50 flex flex-col gap-2 max-w-sm pointer-events-none">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={cn(
                'pointer-events-auto p-3.5 rounded-xl border bg-canvas-primary text-text-primary shadow-panel flex items-start gap-3 animate-in fade-in slide-in-from-top-2 duration-200 text-xs font-sans',
                toast.type === 'success'
                  ? 'border-emerald-signal/40'
                  : toast.type === 'danger'
                  ? 'border-crimson-threat/40'
                  : toast.type === 'warning'
                  ? 'border-amber-warning/40'
                  : 'border-cyan-electric/40'
              )}
            >
              {toast.type === 'success' && (
                <CheckCircle2 className="w-4 h-4 text-emerald-signal shrink-0 mt-0.5" />
              )}
              {toast.type === 'danger' && (
                <AlertCircle className="w-4 h-4 text-crimson-threat shrink-0 mt-0.5" />
              )}
              {toast.type === 'warning' && (
                <AlertTriangle className="w-4 h-4 text-amber-warning shrink-0 mt-0.5" />
              )}
              {toast.type === 'info' && (
                <Info className="w-4 h-4 text-cyan-electric shrink-0 mt-0.5" />
              )}

              <div className="flex-1 space-y-0.5">
                <div className="font-semibold text-text-primary">{toast.title}</div>
                <div className="text-[11px] text-text-secondary leading-relaxed">
                  {toast.message}
                </div>
              </div>

              <button
                type="button"
                onClick={() => removeToast(toast.id)}
                className="text-text-muted hover:text-text-primary p-0.5"
                aria-label="Dismiss notification"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </BrowserRouter>
    </QueryClientProvider>
  )
}
export default App