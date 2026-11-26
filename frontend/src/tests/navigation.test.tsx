import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { LabProtectedRoute } from '@/components/auth/LabProtectedRoute'
import { Sidebar } from '@/components/layout/Sidebar'
import { useAuthStore } from '@/stores/authStore'
import * as systemApi from '@/services/api/system'

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
}

describe('ProtectedRoute, Sidebar & Lab Visibility Tests', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('redirects unauthenticated user to /login route', () => {
    useAuthStore.setState({ token: null, user: null })

    render(
      <MemoryRouter initialEntries={['/protected']}>
        <Routes>
          <Route path="/login" element={<div>Login Screen</div>} />
          <Route
            path="/protected"
            element={
              <ProtectedRoute>
                <div>Protected Content</div>
              </ProtectedRoute>
            }
          />
        </Routes>
      </MemoryRouter>
    )

    expect(screen.getByText('Login Screen')).toBeInTheDocument()
    expect(screen.queryByText('Protected Content')).not.toBeInTheDocument()
  })

  it('renders protected content when user is authenticated', () => {
    useAuthStore.setState({
      token: 'jwt-valid-analyst-token',
      user: {
        id: 1,
        email: 'analyst@kronos.security',
        role: 'analyst',
        is_verified: true,
        created_at: new Date().toISOString(),
      },
      checkAuth: vi.fn(),
    })

    render(
      <MemoryRouter initialEntries={['/protected']}>
        <Routes>
          <Route path="/login" element={<div>Login Screen</div>} />
          <Route
            path="/protected"
            element={
              <ProtectedRoute>
                <div>Protected Content</div>
              </ProtectedRoute>
            }
          />
        </Routes>
      </MemoryRouter>
    )

    expect(screen.getByText('Protected Content')).toBeInTheDocument()
    expect(screen.queryByText('Login Screen')).not.toBeInTheDocument()
  })

  it('enforces role hierarchy and redirects unauthorized roles', () => {
    useAuthStore.setState({
      token: 'jwt-viewer-token',
      user: {
        id: 2,
        email: 'viewer@kronos.security',
        role: 'viewer',
        is_verified: true,
        created_at: new Date().toISOString(),
      },
      checkAuth: vi.fn(),
    })

    render(
      <MemoryRouter initialEntries={['/admin-only']}>
        <Routes>
          <Route path="/app" element={<div>Command Center Home</div>} />
          <Route
            path="/admin-only"
            element={
              <ProtectedRoute requiredRole="admin">
                <div>Admin Secret Panel</div>
              </ProtectedRoute>
            }
          />
        </Routes>
      </MemoryRouter>
    )

    expect(screen.getByText('Command Center Home')).toBeInTheDocument()
    expect(screen.queryByText('Admin Secret Panel')).not.toBeInTheDocument()
  })

  it('shows all 8 primary modules and hides Developer Tools when lab is disabled', async () => {
    vi.spyOn(systemApi, 'getLabAvailabilityApi').mockResolvedValue({
      lab_enabled: false,
      authorized: false,
      role: 'admin',
    })

    useAuthStore.setState({
      token: 'jwt-admin-token',
      user: {
        id: 1,
        email: 'admin@kronos.security',
        role: 'admin',
        is_verified: true,
        created_at: new Date().toISOString(),
      },
      checkAuth: vi.fn(),
    })

    renderWithQuery(
      <MemoryRouter initialEntries={['/app']}>
        <Sidebar collapsed={false} onToggleCollapse={vi.fn()} />
      </MemoryRouter>
    )

    for (const label of [
      'Overview',
      'Network',
      'Live Monitoring',
      'Threats & Incidents',
      'Response Center',
      'AI Intelligence',
      'Reports & History',
      'Settings',
    ]) {
      expect(screen.getByText(label)).toBeInTheDocument()
    }

    await waitFor(() => {
      expect(systemApi.getLabAvailabilityApi).toHaveBeenCalled()
    })
    expect(screen.queryByText('Developer Tools')).not.toBeInTheDocument()
    expect(screen.queryByText('Virtual Camera Lab')).not.toBeInTheDocument()
  })

  it('keeps Developer Tools collapsed by default and reveals lab links only when expanded', async () => {
    vi.spyOn(systemApi, 'getLabAvailabilityApi').mockResolvedValue({
      lab_enabled: true,
      authorized: true,
      role: 'admin',
    })

    useAuthStore.setState({
      token: 'jwt-admin-token',
      user: {
        id: 1,
        email: 'admin@kronos.security',
        role: 'admin',
        is_verified: true,
        created_at: new Date().toISOString(),
      },
      checkAuth: vi.fn(),
    })

    renderWithQuery(
      <MemoryRouter initialEntries={['/app']}>
        <Sidebar collapsed={false} onToggleCollapse={vi.fn()} />
      </MemoryRouter>
    )

    const toggleBtn = await screen.findByText('Developer Tools')
    expect(screen.queryByText('Virtual Camera Lab')).not.toBeInTheDocument()

    fireEvent.click(toggleBtn)
    expect(screen.getByText('Virtual Camera Lab')).toBeInTheDocument()
    expect(screen.getByText('Dataset Replay')).toBeInTheDocument()
    expect(screen.getByText('PCAP Analyzer')).toBeInTheDocument()
  })

  it('blocks direct route access inside LabProtectedRoute when lab is disabled', async () => {
    vi.spyOn(systemApi, 'getLabAvailabilityApi').mockResolvedValue({
      lab_enabled: false,
      authorized: false,
      role: 'analyst',
    })

    useAuthStore.setState({
      token: 'jwt-analyst-token',
      user: {
        id: 3,
        email: 'analyst@kronos.security',
        role: 'analyst',
        is_verified: true,
        created_at: new Date().toISOString(),
      },
      checkAuth: vi.fn(),
    })

    renderWithQuery(
      <MemoryRouter initialEntries={['/app/lab']}>
        <Routes>
          <Route
            path="/app/lab"
            element={
              <LabProtectedRoute>
                <div>Virtual IoT Secret Controls</div>
              </LabProtectedRoute>
            }
          />
        </Routes>
      </MemoryRouter>
    )

    expect(
      await screen.findByText('Developer Tools & Research Lab Disabled')
    ).toBeInTheDocument()
    expect(screen.queryByText('Virtual IoT Secret Controls')).not.toBeInTheDocument()
  })
})
