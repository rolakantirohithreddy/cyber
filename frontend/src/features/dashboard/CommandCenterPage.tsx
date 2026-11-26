import React from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts'
import {
  ArrowRight,
  Radio,
  ShieldCheck,
  Sparkles,
  BrainCircuit,
  Database,
  Cpu,
  Clock,
} from 'lucide-react'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Skeleton } from '@/components/ui/Skeleton'
import { OperationalMetrics } from './OperationalMetrics'
import { PrismBannerArtwork } from '@/assets/brand/PrismArtwork'
import { listIncidentsApi, getTrafficAnalyticsApi, getTrafficTimelineApi } from '@/services/api/incidents'
import { listDevicesApi } from '@/services/api/devices'
import { getMonitoringStatusApi } from '@/services/api/monitoring'
import { getSystemReadinessApi } from '@/services/api/system'
import { describeAttackPlainly, formatNumber, formatPercent, formatRelativeTime } from '@/utils/formatters'
import { useAuthStore } from '@/stores/authStore'

const SEVERITY_COLORS: Record<string, string> = {
  Critical: '#C93048',
  High: '#FFA477',
  Medium: '#7038F5',
  Low: '#50B5A4',
}

export const CommandCenterPage: React.FC = () => {
  const navigate = useNavigate()
  const { user } = useAuthStore()

  const { data: readiness, isLoading: loadingHealth } = useQuery({
    queryKey: ['system-readiness'],
    queryFn: getSystemReadinessApi,
    refetchInterval: 20000,
  })

  const { data: analytics, isLoading: loadingAnalytics } = useQuery({
    queryKey: ['traffic-analytics'],
    queryFn: getTrafficAnalyticsApi,
    refetchInterval: 15000,
  })

  const { data: incidents = [], isLoading: loadingIncidents } = useQuery({
    queryKey: ['incidents', 'overview'],
    queryFn: () => listIncidentsApi({ limit: 8 }),
    refetchInterval: 12000,
  })

  const { data: devices = [] } = useQuery({
    queryKey: ['devices', 'overview'],
    queryFn: () => listDevicesApi(false),
    refetchInterval: 30000,
  })

  const { data: monitoring } = useQuery({
    queryKey: ['monitoring-status'],
    queryFn: getMonitoringStatusApi,
    refetchInterval: 10000,
  })

  const { data: timeline } = useQuery({
    queryKey: ['traffic-timeline', 60],
    queryFn: () => getTrafficTimelineApi(60),
    refetchInterval: 15000,
  })

  const attackChartData = (analytics?.top_attack_vectors || []).map((v) => ({
    name: v.attack_type.replace(/^DDoS-/, '').replace(/_/g, ' '),
    fullName: v.attack_type,
    count: v.count,
  }))

  const sev = analytics?.severity_distribution || { Low: 0, Medium: 0, High: 0, Critical: 0 }
  const severityChartData = [
    { name: 'Critical', value: sev.Critical || 0 },
    { name: 'High', value: sev.High || 0 },
    { name: 'Medium', value: sev.Medium || 0 },
    { name: 'Low', value: sev.Low || 0 },
  ].filter((d) => d.value > 0)

  const totalSeverityCount = severityChartData.reduce((acc, item) => acc + item.value, 0)

  const trustedDevicesCount = devices.filter((d) => d.is_pinned).length
  const packetsObserved = Number(monitoring?.packets_captured ?? monitoring?.packets_seen_last_window ?? 0)
  const monitoringActive = Boolean(monitoring?.monitoring_active ?? monitoring?.active)

  return (
    <div className="space-y-6">
      {/* PRISM Hero Purple Protection Banner */}
      <div className="relative rounded-[24px] prism-banner-violet text-white p-6 sm:p-8 shadow-prism-violet overflow-hidden">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/18 text-xs font-bold">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Welcome back, {user?.full_name || user?.email?.split('@')[0] || 'Operator'}</span>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">
              Your network. Under intelligent protection.
            </h2>
            <p className="text-sm text-white/90 leading-relaxed">
              KRONOS combines fast packet inspection, two-stage XGBoost classification, and readable TreeSHAP explanations so every device event is transparent and actionable.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Button
              variant="secondary"
              size="md"
              onClick={() => navigate('/app/monitoring')}
              className="!bg-white !text-[#202031] hover:!bg-white/90 border-transparent"
              leftIcon={<Radio className="w-4 h-4 text-violet-intelligence" />}
            >
              {monitoringActive ? 'Monitoring Active' : 'Start Monitoring'}
            </Button>
            <button
              type="button"
              onClick={() => navigate('/app/incidents')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-[#191923]/30 hover:bg-[#191923]/45 text-white border border-white/35 transition-colors"
            >
              Investigate Alerts
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="hidden xl:block absolute right-4 bottom-0 w-72 opacity-50 pointer-events-none">
          <PrismBannerArtwork />
        </div>
      </div>

      {/* 4 Colourful PRISM Gradient KPI Metric Cards */}
      <OperationalMetrics
        connectedDevices={devices.length}
        trustedDevices={trustedDevicesCount}
        networkActivitySamples={analytics?.total_traffic_samples || 0}
        packetsObserved={packetsObserved}
        detectedThreats={analytics?.total_incidents || 0}
        mitigatedThreats={analytics?.mitigated_incidents || 0}
        systemReady={readiness ? readiness.status === 'ready' : true}
        pipelineAlive={readiness?.detection_pipeline?.worker_alive ?? true}
      />

      {/* Charts Row: Attack Breakdown Bar Chart + Clean Severity Donut */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-7">
          <CardHeader>
            <div>
              <CardTitle>Detected Attack Breakdown</CardTitle>
              <p className="text-xs text-text-secondary mt-0.5">
                Top recognized threat patterns sorted by real incident count
              </p>
            </div>
            <Badge variant="violet">
              {formatNumber(analytics?.total_incidents || 0)} total
            </Badge>
          </CardHeader>
          <CardContent>
            {loadingAnalytics ? (
              <Skeleton className="h-64 w-full" />
            ) : attackChartData.length === 0 ? (
              <div className="h-64 flex flex-col items-center justify-center text-center px-4 space-y-2">
                <ShieldCheck className="w-8 h-8 text-emerald-signal" />
                <p className="font-display text-sm font-bold text-text-primary">
                  No attack vectors recorded yet
                </p>
                <p className="text-xs text-text-secondary max-w-sm">
                  Start Live Monitoring or run a controlled verification scenario in Developer Tools to populate attack breakdown statistics.
                </p>
              </div>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={attackChartData} margin={{ top: 10, right: 12, left: -16, bottom: 8 }}>
                    <defs>
                      <linearGradient id="prismBarGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#7038F5" />
                        <stop offset="100%" stopColor="#8657FF" stopOpacity={0.75} />
                      </linearGradient>
                    </defs>
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 11, fill: 'var(--text-secondary)' }}
                      axisLine={false}
                      tickLine={false}
                      interval={0}
                      angle={-12}
                      textAnchor="end"
                      height={44}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: 'var(--text-secondary)' }}
                      axisLine={false}
                      tickLine={false}
                      allowDecimals={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--surface-primary)',
                        borderColor: 'var(--border-subtle)',
                        borderRadius: '14px',
                        color: 'var(--text-primary)',
                        fontSize: '12px',
                      }}
                    />
                    <Bar
                      dataKey="count"
                      name="Incidents"
                      fill="url(#prismBarGrad)"
                      radius={[10, 10, 4, 4]}
                      maxBarSize={44}
                      isAnimationActive={false}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <div>
              <CardTitle>Alert Severity Mix</CardTitle>
              <p className="text-xs text-text-secondary mt-0.5">
                Risk priority breakdown across recorded detections
              </p>
            </div>
            <Badge variant={readiness?.ml_engine?.ready ? 'emerald' : 'warning'}>
              {readiness?.ml_engine?.ready ? 'ML Ready' : 'Checking'}
            </Badge>
          </CardHeader>
          <CardContent className="flex flex-col sm:flex-row items-center gap-6">
            {loadingAnalytics ? (
              <Skeleton className="h-56 w-full" />
            ) : totalSeverityCount === 0 ? (
              <div className="h-56 w-full flex flex-col items-center justify-center text-center space-y-2">
                <p className="font-display text-sm font-bold text-text-primary">No alerts categorized</p>
                <p className="text-xs text-text-secondary">Severity rings fill as alerts arrive.</p>
              </div>
            ) : (
              <>
                <div className="h-52 w-52 shrink-0 relative">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={severityChartData}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={56}
                        outerRadius={82}
                        paddingAngle={4}
                        stroke="none"
                        isAnimationActive={false}
                      >
                        {severityChartData.map((entry) => (
                          <Cell
                            key={entry.name}
                            fill={SEVERITY_COLORS[entry.name] || '#8657FF'}
                          />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'var(--surface-primary)',
                          borderColor: 'var(--border-subtle)',
                          borderRadius: '12px',
                          color: 'var(--text-primary)',
                          fontSize: '12px',
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                    <span className="font-display text-2xl font-extrabold text-text-primary">
                      {formatNumber(totalSeverityCount)}
                    </span>
                    <span className="text-[11px] text-text-secondary">Incidents</span>
                  </div>
                </div>

                <div className="flex-1 w-full space-y-2.5">
                  {(['Critical', 'High', 'Medium', 'Low'] as const).map((lvl) => {
                    const count = sev[lvl] || 0
                    const pct = totalSeverityCount > 0 ? Math.round((count / totalSeverityCount) * 100) : 0
                    return (
                      <div key={lvl} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="flex items-center gap-2 font-semibold text-text-primary">
                            <span
                              className="w-2.5 h-2.5 rounded-full"
                              style={{ backgroundColor: SEVERITY_COLORS[lvl] }}
                            />
                            {lvl}
                          </span>
                          <span className="font-mono text-text-secondary">
                            {formatNumber(count)} ({pct}%)
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-canvas-secondary overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${pct}%`,
                              backgroundColor: SEVERITY_COLORS[lvl],
                            }}
                          />
                        </div>
                      </div>
                    )
                  })}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Bottom Row: Recent Attacks + Recent Activity Timeline & Health Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-8">
          <CardHeader>
            <div>
              <CardTitle>Recent Detections</CardTitle>
              <p className="text-xs text-text-secondary mt-0.5">
                Click any row for a plain-English TreeSHAP explanation and containment options
              </p>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate('/app/incidents')}
              rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
            >
              All Incidents
            </Button>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            {loadingIncidents ? (
              <div className="p-5 space-y-3">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            ) : incidents.length === 0 ? (
              <div className="p-8 text-center text-sm text-text-secondary">
                No security incidents detected yet. Your monitored endpoints look calm.
              </div>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-border-subtle text-[11px] font-bold uppercase tracking-wider text-text-secondary">
                    <th className="py-3 px-5">Threat</th>
                    <th className="py-3 px-4">Source</th>
                    <th className="py-3 px-4">Severity</th>
                    <th className="py-3 px-4">Confidence</th>
                    <th className="py-3 px-4">Time</th>
                    <th className="py-3 px-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle text-sm">
                  {incidents.map((inc) => (
                    <tr
                      key={inc.id}
                      onClick={() => navigate(`/app/incidents/${inc.id}`)}
                      className="hover:bg-canvas-secondary/70 cursor-pointer transition-colors"
                    >
                      <td className="py-3.5 px-5">
                        <p className="font-display font-bold text-text-primary">{inc.attack_type}</p>
                        <p className="text-xs text-text-secondary line-clamp-1 max-w-xs">
                          {describeAttackPlainly(inc.attack_type)}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-text-secondary">
                        {inc.source_ip}
                      </td>
                      <td className="py-3.5 px-4">
                        <Badge variant="severity" severity={inc.risk_label} dot />
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-text-primary font-semibold">
                        {formatPercent(inc.confidence)}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-text-secondary whitespace-nowrap">
                        {formatRelativeTime(inc.timestamp)}
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-violet-intelligence">
                          Investigate <ArrowRight className="w-3 h-3" />
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>

        {/* System Status & Recent Telemetry Activity */}
        <div className="lg:col-span-4 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Platform Readiness</CardTitle>
              <Badge variant={loadingHealth ? 'default' : readiness?.status === 'ready' ? 'emerald' : 'warning'}>
                {readiness?.status === 'ready' ? 'Operational' : readiness?.status || 'Loading'}
              </Badge>
            </CardHeader>
            <CardContent className="space-y-3 text-xs sm:text-sm">
              <div className="flex items-center justify-between p-3 rounded-2xl bg-canvas-secondary">
                <span className="flex items-center gap-2 font-medium text-text-primary">
                  <BrainCircuit className="w-4 h-4 text-violet-intelligence" />
                  XGBoost Engine
                </span>
                <span className="font-semibold text-emerald-signal">
                  {readiness?.ml_engine?.ready ? `${readiness.ml_engine.stage2_classes_count} Classes` : 'Loading'}
                </span>
              </div>
              <div className="flex items-center justify-between p-3 rounded-2xl bg-canvas-secondary">
                <span className="flex items-center gap-2 font-medium text-text-primary">
                  <Radio className="w-4 h-4 text-prism-blue" />
                  Packet Capture
                </span>
                <span className="font-semibold text-text-primary">
                  {readiness?.capture_driver?.npcap_available || readiness?.capture_driver?.available
                    ? 'Npcap Ready'
                    : 'Fallback'}
                </span>
              </div>
              <div className="flex items-center justify-between p-3 rounded-2xl bg-canvas-secondary">
                <span className="flex items-center gap-2 font-medium text-text-primary">
                  <Database className="w-4 h-4 text-prism-mint" />
                  Database
                </span>
                <span className="font-semibold text-emerald-signal">
                  {readiness?.database?.connected ? 'Connected' : 'Check DB'}
                </span>
              </div>
              <div className="flex items-center justify-between p-3 rounded-2xl bg-canvas-secondary">
                <span className="flex items-center gap-2 font-medium text-text-primary">
                  <Cpu className="w-4 h-4 text-prism-peach" />
                  AI Assistant Mode
                </span>
                <span className="font-semibold text-text-secondary">
                  {readiness?.llm_provider?.provider === 'google_gemini' &&
                  readiness?.llm_provider?.status === 'ready'
                    ? 'Gemini Live'
                    : 'Offline SOC Rules'}
                </span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Recent Activity Window</CardTitle>
              <Clock className="w-4 h-4 text-text-muted" />
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex justify-between text-xs text-text-secondary">
                <span>Samples in last {timeline?.window_minutes || 60} min</span>
                <span className="font-bold text-text-primary">
                  {formatNumber(timeline?.sample_count || 0)}
                </span>
              </div>
              <div className="flex justify-between text-xs text-text-secondary">
                <span>Average Pipeline Latency</span>
                <span className="font-bold text-text-primary">
                  {analytics?.avg_pipeline_latency_ms
                    ? `${analytics.avg_pipeline_latency_ms.toFixed(1)} ms`
                    : '—'}
                </span>
              </div>
              <div className="flex justify-between text-xs text-text-secondary">
                <span>Peak Observed Packet Rate</span>
                <span className="font-bold text-text-primary">
                  {analytics?.traffic_rates?.peak_packet_rate
                    ? `${formatNumber(analytics.traffic_rates.peak_packet_rate, 1)} pps`
                    : '0 pps'}
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
