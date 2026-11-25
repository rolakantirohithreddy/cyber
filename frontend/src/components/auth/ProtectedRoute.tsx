import React, { useEffect } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuthStore } from '@/stores/authStore'

interface ProtectedRouteProps {
  children: React.ReactNode
  requiredRole?: 'admin' | 'analyst' | 'viewer'
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children, requiredRole }) => {
  const { token, user, isLoading, checkAuth } = useAuthStore()
  const location = useLocation()

  useEffect(() => {
    if (token && !user && !isLoading) {
      checkAuth()
    }
  }, [token, user, isLoading, checkAuth])

  if (!token) {
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  if (token && !user) {
    return (
      <div className="min-h-screen bg-canvas flex flex-col items-center justify-center gap-3 text-text-muted">
        <div className="w-8 h-8 border-2 border-cyan-electric border-t-transparent rounded-full animate-spin" />
        <p className="text-xs font-mono tracking-wider">Verifying analyst session...</p>
      </div>
    )
  }

  if (requiredRole && user) {
    const roleHierarchy = { admin: 3, analyst: 2, viewer: 1 }
    const userLevel = roleHierarchy[user.role] || 1
    const requiredLevel = roleHierarchy[requiredRole] || 1

    if (userLevel < requiredLevel) {
      return (
        <Navigate
          to="/app"
          state={{
            authError: `Insufficient permissions: '${requiredRole}' role or higher is required for ${location.pathname}.`,
          }}
          replace
        />
      )
    }
  }

  return <>{children}</>
}
export default ProtectedRoute