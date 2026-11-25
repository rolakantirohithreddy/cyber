import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  Radio,
  ShieldAlert,
  Network,
  LifeBuoy,
  FileText,
  Bot,
  Zap,
} from 'lucide-react'
import { OperationalMetrics } from './OperationalMetrics'
import { ThreatTimelineWidget } from './ThreatTimelineWidget'
import { IncidentFeedWidget } from './IncidentFeedWidget'
import { SystemHealthWidget } from './SystemHealthWidget'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { getSystemReadinessApi } from '@/services/api/system'
import { listIncidentsApi, getTrafficTimelineApi, getTrafficAnalyticsApi, downloadSessionSummaryPdfApi } from '@/services/api/incidents'
import { listDevicesApi } from '@/services/api/devices'
import { getMonitoringStatusApi } from '@/services/api/monitoring'

export const CommandCenterPage: React.FC = () => {
  const navigate = useNavigate()
  const [timelineMinutes, setTimelineMinutes] = useState(15)
  const [downloadingReport, setDownloadingReport] = useState(false)

  // 1. System Readiness
  const { data: readiness, isLoading: readinessLoading } = useQuery({
    queryKey: ['system-readiness'],
    queryFn: getSystemReadinessApi,
    refetchInterval: 12000,
  })

  // 2. Traffic Analytics
  const { data: analytics, isLoading: analyticsLoading } = useQuery({
    queryKey: ['traffic-analytics'],
    queryFn: getTrafficAnalyticsApi,
    refetchInterval: 10000,
  })

  // 3. Traffic Timeline
  const { data: timelineData, isLoading: timelineLoading } = useQuery({
    queryKey: ['traffic-timeline', timelineMinutes],
    queryFn: () => getTrafficTimelineApi(timelineMinutes),
    refetchInterval: 6000,
  })

  // 4. Incidents Feed
  const { data: incidents = [], isLoading: incidentsLoading } = useQuery({
    queryKey: ['incidents'],
    queryFn: () => listIncidentsApi({ limit: 10 }),
    refetchInterval: 6000,
  })

  // 5. Device count
  const { data: devices = [] } = useQuery({
    queryKey: ['devices'],
    queryFn: () => listDevicesApi(false),
    refetchInterval: 20000,
  })

  // 6. Monitoring state
  const { data: monitoringStatus } = useQuery({
    queryKey: ['monitoring-status'],
    queryFn: getMonitoringStatusApi,
    refetchInterval: 8000,
  })

  const handleDownloadReport = async () => {
    setDownloadingReport(true)
    try {
      const blob = await downloadSessionSummaryPdfApi()
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `kronos-session-summary-${new Date().toISOString().slice(0, 10)}.pdf`
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.URL.revokeObjectURL(url)
    } catch (err) {
      console.error('Failed to download PDF report:', err)
    } finally {
      setDownloadingReport(false)
    }
  }

  const agents = [
    { name: 'RAG Threat Intel', type: 'Deterministic KB', status: 'Ready' },
    { name: 'Risk Scorer', type: 'Deterministic (0-100)', status: 'Ready' },
    { name: 'Evidence Agent', type: 'SHAP Baselines', status: 'Ready' },
    { name: 'Mitigation Agent', type: 'Action Matrix', status: 'Ready' },
    { name: 'Validation Agent', type: 'Safety Gatekeeper', status: 'Ready' },
    { name: 'Report Agent', type: 'Summary Synthesizer', status: 'Ready' },
  ]

  return (
    <div className="space-y-5 max-w-[1720px] mx-auto">
      {/* Top Operational Metrics Row */}
      <OperationalMetrics
        analytics={analytics}
        readiness={readiness}
        deviceCount={devices.length}
        mitigatedCount={incidents.filter((i) => i.mitigated).length || (analytics as any)?.mitigated_incidents}
        activeMonitoring={Boolean(monitoringStatus?.active)}
      />

      {/* Main Operations Split: Timeline (Left) & Incident Feed (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 h-[360px]">
          <ThreatTimelineWidget
            data={timelineData}
            isLoading={timelineLoading}
            selectedMinutes={timelineMinutes}
            onSelectMinutes={setTimelineMinutes}
          />
        </div>
        <div className="lg:col-span-4 h-[360px]">
          <IncidentFeedWidget incidents={incidents} isLoading={incidentsLoading} />
        </div>
      </div>

      {/* Multi-Agent Intelligence Activity Strip */}
      <Card className="p-4 bg-canvas-secondary border-border-subtle">
        <div className="flex items-center justify-between pb-3 border-b border-border-subtle/50 mb-3">
          <div className="flex items-center gap-2">
            <Bot className="w-4 h-4 text-violet-intelligence" />
            <h3 className="font-display text-xs font-semibold text-text-primary tracking-wide uppercase">
              Deterministic 6-Agent Incident Orchestration Pipeline
            </h3>
          </div>
          <button
            onClick={() => navigate('/app/agents')}
            className="text-xs font-mono text-cyan-electric hover:underline flex items-center gap-1"
          >
            <span>Inspect Graph & Traces</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {agents.map((ag, i) => (
            <div
              key={ag.name}
              className="p-2.5 rounded-md bg-canvas-primary border border-border-subtle/70 flex flex-col justify-between"
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono text-text-muted">#0{i + 1}</span>
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-signal" />
              </div>
              <div className="mt-1">
                <h4 className="text-xs font-semibold text-text-primary truncate">{ag.name}</h4>
                <p className="text-[10px] font-mono text-cyan-electric/80 truncate mt-0.5">{ag.type}</p>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Bottom Row: System Vitals & Quick Operational Action Launcher */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* System Intelligence Vitals */}
        <div className="lg:col-span-8">
          <SystemHealthWidget readiness={readiness} isLoading={readinessLoading} />
        </div>

        {/* Quick Operational Launchpad */}
        <div className="lg:col-span-4">
          <Card className="h-full p-4 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 pb-3 border-b border-border-subtle/50 mb-3">
                <Zap className="w-4 h-4 text-cyan-electric" />
                <h3 className="font-display text-sm font-semibold text-text-primary">
                  Operational Controls
                </h3>
              </div>
              <p className="text-xs text-text-secondary leading-relaxed mb-4">
                Execute controlled detection, simulation scenarios, and forensic analysis across network endpoints.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Button
                variant="secondary"
                size="sm"
                className="justify-start text-xs"
                leftIcon={<Radio className="w-3.5 h-3.5 text-cyan-electric" />}
                onClick={() => navigate('/app/monitoring')}
              >
                Live Monitoring
              </Button>
              <Button
                variant="secondary"
                size="sm"
                className="justify-start text-xs"
                leftIcon={<Network className="w-3.5 h-3.5 text-violet-intelligence" />}
                onClick={() => navigate('/app/network')}
              >
                Network Devices
              </Button>
              <Button
                variant="secondary"
                size="sm"
                className="justify-start text-xs"
                leftIcon={<ShieldAlert className="w-3.5 h-3.5 text-amber-warning" />}
                onClick={() => navigate('/app/incidents')}
              >
                Inspect Threats
              </Button>
              <Button
                variant="secondary"
                size="sm"
                className="justify-start text-xs"
                leftIcon={<LifeBuoy className="w-3.5 h-3.5 text-emerald-signal" />}
                onClick={() => navigate('/app/response')}
              >
                Response Center
              </Button>
              <Button
                variant="primary"
                size="sm"
                className="col-span-2 justify-center text-xs mt-1"
                leftIcon={<FileText className="w-3.5 h-3.5" />}
                isLoading={downloadingReport}
                onClick={handleDownloadReport}
              >
                Export Executive PDF Summary
              </Button>
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}
