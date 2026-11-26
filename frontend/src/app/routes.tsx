import React from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { AppShell } from '@/components/layout/AppShell'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { LabProtectedRoute } from '@/components/auth/LabProtectedRoute'
import { RouteErrorBoundary } from '@/components/ui/ErrorBoundary'

import { LandingPage } from '@/features/public/LandingPage'
import { LoginPage } from '@/features/auth/LoginPage'
import { RegisterPage } from '@/features/auth/RegisterPage'
import { OTPVerifyPage } from '@/features/auth/OTPVerifyPage'
import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage'
import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage'

import { OverviewPage } from '@/features/dashboard/OverviewPage'
import { NetworkPage } from '@/features/network/NetworkPage'
import { LiveMonitoringPage } from '@/features/monitoring/LiveMonitoringPage'
import { ThreatInvestigationPage } from '@/features/incidents/ThreatInvestigationPage'
import { ResponseCenterPage } from '@/features/response/ResponseCenterPage'
import { AIIntelligencePage } from '@/features/ai/AIIntelligencePage'
import { ReportsHistoryPage } from '@/features/reports/ReportsHistoryPage'
import { NotificationsPage } from '@/features/notifications/NotificationsPage'
import { ProfilePage } from '@/features/profile/ProfilePage'
import { SettingsPage } from '@/features/settings/SettingsPage'
import { AssistantPage } from '@/features/assistant/AssistantPage'

import { VirtualLabPage } from '@/features/lab/VirtualLabPage'
import { DatasetReplayPage } from '@/features/replay/DatasetReplayPage'
import { PcapAnalyzerPage } from '@/features/pcap/PcapAnalyzerPage'

export const AppRoutes: React.FC = () => {
  return (
    <Routes>
      {/* Public Website & Dedicated Auth Routes */}
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/verify-otp" element={<OTPVerifyPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />

      {/* Authenticated PRISM Console */}
      <Route
        path="/app"
        element={
          <ProtectedRoute>
            <AppShell />
          </ProtectedRoute>
        }
      >
        <Route index element={<RouteErrorBoundary sectionName="Overview"><OverviewPage /></RouteErrorBoundary>} />
        <Route path="vitals" element={<RouteErrorBoundary sectionName="System Vitals"><OverviewPage defaultTab="vitals" /></RouteErrorBoundary>} />

        <Route path="network" element={<RouteErrorBoundary sectionName="Network"><NetworkPage /></RouteErrorBoundary>} />
        <Route path="devices" element={<RouteErrorBoundary sectionName="Devices"><NetworkPage defaultTab="devices" /></RouteErrorBoundary>} />
        <Route path="topology" element={<RouteErrorBoundary sectionName="Network Map"><NetworkPage defaultTab="topology" /></RouteErrorBoundary>} />

        <Route path="monitoring" element={<RouteErrorBoundary sectionName="Live Monitoring"><LiveMonitoringPage /></RouteErrorBoundary>} />

        <Route path="incidents" element={<RouteErrorBoundary sectionName="Threats & Incidents"><ThreatInvestigationPage /></RouteErrorBoundary>} />
        <Route path="incidents/:id" element={<RouteErrorBoundary sectionName="Incident Investigation"><ThreatInvestigationPage /></RouteErrorBoundary>} />
        <Route path="response" element={<RouteErrorBoundary sectionName="Response Center"><ResponseCenterPage /></RouteErrorBoundary>} />

        <Route path="ai" element={<RouteErrorBoundary sectionName="AI Intelligence"><AIIntelligencePage /></RouteErrorBoundary>} />
        <Route path="agents" element={<RouteErrorBoundary sectionName="6 Agents"><AIIntelligencePage defaultTab="agents" /></RouteErrorBoundary>} />
        <Route path="models" element={<RouteErrorBoundary sectionName="Detection Models"><AIIntelligencePage defaultTab="models" /></RouteErrorBoundary>} />
        <Route path="knowledge" element={<RouteErrorBoundary sectionName="Threat Knowledge"><AIIntelligencePage defaultTab="knowledge" /></RouteErrorBoundary>} />

        <Route path="reports" element={<RouteErrorBoundary sectionName="Reports & History"><ReportsHistoryPage /></RouteErrorBoundary>} />
        <Route path="logs" element={<RouteErrorBoundary sectionName="Audit Logs"><ReportsHistoryPage defaultTab="logs" /></RouteErrorBoundary>} />
        <Route path="notifications" element={<RouteErrorBoundary sectionName="Notifications"><NotificationsPage /></RouteErrorBoundary>} />

        <Route path="assistant" element={<RouteErrorBoundary sectionName="AI Assistant"><AssistantPage /></RouteErrorBoundary>} />
        <Route path="settings" element={<RouteErrorBoundary sectionName="Settings"><SettingsPage /></RouteErrorBoundary>} />
        <Route path="profile" element={<RouteErrorBoundary sectionName="Profile"><ProfilePage /></RouteErrorBoundary>} />

        {/* Admin-Policy-Gated Developer Tools */}
        <Route
          path="lab"
          element={
            <LabProtectedRoute>
              <RouteErrorBoundary sectionName="Virtual Camera Lab">
                <VirtualLabPage />
              </RouteErrorBoundary>
            </LabProtectedRoute>
          }
        />
        <Route
          path="replay"
          element={
            <LabProtectedRoute>
              <RouteErrorBoundary sectionName="Dataset Replay">
                <DatasetReplayPage />
              </RouteErrorBoundary>
            </LabProtectedRoute>
          }
        />
        <Route
          path="pcap"
          element={
            <LabProtectedRoute>
              <RouteErrorBoundary sectionName="PCAP Analyzer">
                <PcapAnalyzerPage />
              </RouteErrorBoundary>
            </LabProtectedRoute>
          }
        />
      </Route>

      {/* Safe Fallback to Public Website (Never redirects unauthenticated visitor to login) */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
