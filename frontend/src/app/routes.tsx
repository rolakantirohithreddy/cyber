import React from 'react'
import { Routes, Route, Navigate, useParams } from 'react-router-dom'
import { AppShell } from '@/components/layout/AppShell'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { LabProtectedRoute } from '@/components/auth/LabProtectedRoute'
import { RouteErrorBoundary } from '@/components/ui/ErrorBoundary'

// Public Website
import { LandingPage } from '@/features/public/LandingPage'

// Authentication Views
import { LoginPage } from '@/features/auth/LoginPage'
import { RegisterPage } from '@/features/auth/RegisterPage'
import { OTPVerifyPage } from '@/features/auth/OTPVerifyPage'
import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage'

// 8 Simplified Primary Authenticated Modules
import { OverviewPage } from '@/features/dashboard/OverviewPage'
import { NetworkPage } from '@/features/network/NetworkPage'
import { LiveMonitoringPage } from '@/features/monitoring/LiveMonitoringPage'
import { ThreatInvestigationPage } from '@/features/incidents/ThreatInvestigationPage'
import { ResponseCenterPage } from '@/features/response/ResponseCenterPage'
import { AIIntelligencePage } from '@/features/agents/AIIntelligencePage'
import { ReportsHistoryPage } from '@/features/reports/ReportsHistoryPage'
import { SettingsPage } from '@/features/settings/SettingsPage'

// Hidden Research & Developer Lab Utilities + Assistant
import { VirtualLabPage } from '@/features/laboratory/VirtualLabPage'
import { DatasetReplayPage } from '@/features/replay/DatasetReplayPage'
import { PcapAnalyzerPage } from '@/features/pcap/PcapAnalyzerPage'
import { MentorPresentationPage } from '@/features/presentation/MentorPresentationPage'
import { AssistantPage } from '@/features/assistant/AssistantPage'

const LegacyIncidentRedirect: React.FC = () => {
  const { id } = useParams<{ id: string }>()
  return <Navigate to={id ? `/app/incidents/${id}` : '/app/incidents'} replace />
}

export const AppRoutes: React.FC = () => {
  return (
    <Routes>
      {/* ── Public Website ────────────────────────────────────────────── */}
      <Route path="/" element={<RouteErrorBoundary sectionName="Home"><LandingPage /></RouteErrorBoundary>} />

      {/* ── Authentication Console ────────────────────────────────────── */}
      <Route path="/login" element={<RouteErrorBoundary sectionName="Sign In"><LoginPage /></RouteErrorBoundary>} />
      <Route path="/register" element={<RouteErrorBoundary sectionName="Create Account"><RegisterPage /></RouteErrorBoundary>} />
      <Route path="/verify-otp" element={<RouteErrorBoundary sectionName="Verify Email"><OTPVerifyPage /></RouteErrorBoundary>} />
      <Route path="/forgot-password" element={<RouteErrorBoundary sectionName="Password Recovery"><ForgotPasswordPage /></RouteErrorBoundary>} />

      {/* ── Authenticated Workspace (/app/*) ──────────────────────────── */}
      <Route
        path="/app"
        element={
          <ProtectedRoute>
            <AppShell />
          </ProtectedRoute>
        }
      >
        {/* 1. Overview (Command Center, Recent Attacks, Vitals, Notifications) */}
        <Route index element={<RouteErrorBoundary sectionName="Overview"><OverviewPage /></RouteErrorBoundary>} />
        <Route path="vitals" element={<RouteErrorBoundary sectionName="System Vitals"><OverviewPage initialTab="vitals" /></RouteErrorBoundary>} />
        <Route path="notifications" element={<RouteErrorBoundary sectionName="Notifications"><OverviewPage initialTab="notifications" /></RouteErrorBoundary>} />
        <Route path="diagnostics" element={<Navigate to="/app/vitals" replace />} />

        {/* 2. Network (Devices, Topology, Remote Pairing) */}
        <Route path="network" element={<RouteErrorBoundary sectionName="Network"><NetworkPage /></RouteErrorBoundary>} />
        <Route path="devices" element={<RouteErrorBoundary sectionName="Device Inventory"><NetworkPage initialTab="devices" /></RouteErrorBoundary>} />
        <Route path="topology" element={<RouteErrorBoundary sectionName="Network Map"><NetworkPage initialTab="topology" /></RouteErrorBoundary>} />

        {/* 3. Live Monitoring */}
        <Route path="monitoring" element={<RouteErrorBoundary sectionName="Live Monitoring"><LiveMonitoringPage /></RouteErrorBoundary>} />

        {/* 4. Threats & Incidents */}
        <Route path="incidents" element={<RouteErrorBoundary sectionName="Threats & Incidents"><ThreatInvestigationPage /></RouteErrorBoundary>} />
        <Route path="incidents/:id" element={<RouteErrorBoundary sectionName="Threat Investigation"><ThreatInvestigationPage /></RouteErrorBoundary>} />

        {/* 5. Response Center */}
        <Route path="response" element={<RouteErrorBoundary sectionName="Response Center"><ResponseCenterPage /></RouteErrorBoundary>} />

        {/* 6. AI Intelligence (Agents, Models, Threat Knowledge tabs) */}
        <Route path="ai" element={<RouteErrorBoundary sectionName="AI Intelligence"><AIIntelligencePage /></RouteErrorBoundary>} />
        <Route path="agents" element={<RouteErrorBoundary sectionName="Agents"><AIIntelligencePage initialTab="agents" /></RouteErrorBoundary>} />
        <Route path="model" element={<RouteErrorBoundary sectionName="Models"><AIIntelligencePage initialTab="models" /></RouteErrorBoundary>} />
        <Route path="knowledge" element={<RouteErrorBoundary sectionName="Threat Knowledge"><AIIntelligencePage initialTab="knowledge" /></RouteErrorBoundary>} />

        {/* 7. Reports & History */}
        <Route path="reports" element={<RouteErrorBoundary sectionName="Reports & History"><ReportsHistoryPage /></RouteErrorBoundary>} />
        <Route path="logs" element={<RouteErrorBoundary sectionName="Audit Logs"><ReportsHistoryPage initialTab="logs" /></RouteErrorBoundary>} />

        {/* 8. Settings (Appearance, Profile, Alerts, Admin Controls) */}
        <Route path="settings" element={<RouteErrorBoundary sectionName="Settings"><SettingsPage /></RouteErrorBoundary>} />
        <Route path="profile" element={<RouteErrorBoundary sectionName="Account Profile"><SettingsPage initialTab="profile" /></RouteErrorBoundary>} />

        {/* Dedicated AI Assistant Page */}
        <Route path="assistant" element={<RouteErrorBoundary sectionName="AI Assistant"><AssistantPage /></RouteErrorBoundary>} />

        {/* Hidden Developer Tools / Research Lab (Role + Admin Policy Gated) */}
        <Route
          path="lab"
          element={
            <LabProtectedRoute>
              <RouteErrorBoundary sectionName="Virtual IoT Lab"><VirtualLabPage /></RouteErrorBoundary>
            </LabProtectedRoute>
          }
        />
        <Route
          path="replay"
          element={
            <LabProtectedRoute>
              <RouteErrorBoundary sectionName="Dataset Replay"><DatasetReplayPage /></RouteErrorBoundary>
            </LabProtectedRoute>
          }
        />
        <Route
          path="pcap"
          element={
            <LabProtectedRoute>
              <RouteErrorBoundary sectionName="PCAP Analyzer"><PcapAnalyzerPage /></RouteErrorBoundary>
            </LabProtectedRoute>
          }
        />
        <Route
          path="presentation"
          element={
            <LabProtectedRoute>
              <RouteErrorBoundary sectionName="Demo Walkthrough"><MentorPresentationPage /></RouteErrorBoundary>
            </LabProtectedRoute>
          }
        />
      </Route>

      {/* ── Safe Direct Legacy Aliases ────────────────────────────────── */}
      <Route path="/dashboard" element={<Navigate to="/app" replace />} />
      <Route path="/vitals" element={<Navigate to="/app/vitals" replace />} />
      <Route path="/diagnostics" element={<Navigate to="/app/vitals" replace />} />
      <Route path="/network" element={<Navigate to="/app/network" replace />} />
      <Route path="/topology" element={<Navigate to="/app/topology" replace />} />
      <Route path="/devices" element={<Navigate to="/app/devices" replace />} />
      <Route path="/monitoring" element={<Navigate to="/app/monitoring" replace />} />
      <Route path="/incidents" element={<Navigate to="/app/incidents" replace />} />
      <Route path="/incidents/:id" element={<LegacyIncidentRedirect />} />
      <Route path="/ai" element={<Navigate to="/app/ai" replace />} />
      <Route path="/agents" element={<Navigate to="/app/agents" replace />} />
      <Route path="/model" element={<Navigate to="/app/model" replace />} />
      <Route path="/knowledge" element={<Navigate to="/app/knowledge" replace />} />
      <Route path="/assistant" element={<Navigate to="/app/assistant" replace />} />
      <Route path="/response" element={<Navigate to="/app/response" replace />} />
      <Route path="/reports" element={<Navigate to="/app/reports" replace />} />
      <Route path="/lab" element={<Navigate to="/app/lab" replace />} />
      <Route path="/replay" element={<Navigate to="/app/replay" replace />} />
      <Route path="/pcap" element={<Navigate to="/app/pcap" replace />} />
      <Route path="/presentation" element={<Navigate to="/app/presentation" replace />} />
      <Route path="/profile" element={<Navigate to="/app/profile" replace />} />
      <Route path="/logs" element={<Navigate to="/app/logs" replace />} />
      <Route path="/notifications" element={<Navigate to="/app/notifications" replace />} />
      <Route path="/settings" element={<Navigate to="/app/settings" replace />} />

      {/* ── Catch-all Fallback ────────────────────────────────────────── */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default AppRoutes
