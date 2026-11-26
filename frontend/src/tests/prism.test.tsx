import React from 'react'
import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { LandingPage } from '@/features/public/LandingPage'
import { ArchitectureDiagram } from '@/components/public/ArchitectureDiagram'
import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage'
import { OperationalMetrics } from '@/features/dashboard/OperationalMetrics'
import { useAuthStore } from '@/stores/authStore'

function wrap(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>
  )
}

describe('KRONOS PRISM Frontend Suite', () => {
  beforeEach(() => {
    useAuthStore.setState({ token: null, user: null, checkAuth: async () => {} })
  })

  it('renders the public homepage without requiring authentication', () => {
    wrap(<LandingPage />)
    expect(screen.getAllByText(/Intelligence beyond threats\./i).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Explore KRONOS/i).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Sign In/i).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Create Account/i).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/3,839,370/).length).toBeGreaterThan(0)
  })

  it('allows interactive stage selection in ArchitectureDiagram', () => {
    wrap(<ArchitectureDiagram />)
    const shapBtn = screen.getByRole('button', { name: /TreeSHAP/i })
    fireEvent.click(shapBtn)
    expect(screen.getByText(/TreeSHAP Explanation/i)).toBeInTheDocument()
    expect(screen.getByText(/Stage 5 of 8/i)).toBeInTheDocument()
  })

  it('renders dedicated ResetPasswordPage with OTP & password confirmation inputs', () => {
    wrap(<ResetPasswordPage />)
    expect(screen.getByLabelText(/Email Address/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/6-Digit Recovery Code/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/^New Password$/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/Confirm New Password/i)).toBeInTheDocument()
  })

  it('renders PRISM gradient KPI cards cleanly', () => {
    render(
      <OperationalMetrics
        connectedDevices={6}
        trustedDevices={3}
        networkActivitySamples={142}
        packetsObserved={840}
        detectedThreats={4}
        mitigatedThreats={2}
        systemReady={true}
        pipelineAlive={true}
      />
    )
    expect(screen.getByText('Connected Devices')).toBeInTheDocument()
    expect(screen.getByText('6')).toBeInTheDocument()
    expect(screen.getByText('Optimal')).toBeInTheDocument()
  })
})
