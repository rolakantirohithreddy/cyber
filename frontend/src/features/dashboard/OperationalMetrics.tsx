import React from 'react'
import { ShieldAlert, Cpu, Activity, Zap, CheckCircle2, Radio } from 'lucide-react'
import { Card } from '@/components/ui/Card'
import { formatNumber, formatLatencyMs } from '@/utils/formatters'
import type { SystemReadiness, TrafficAnalytics } from '@/services/api/types'

interface OperationalMetricsProps {
  analytics?: TrafficAnalytics
  readiness?: SystemReadiness
  deviceCount?: number
  mitigatedCount?: number
  activeMonitoring?: boolean
}

export const OperationalMetrics: React.FC<OperationalMetricsProps> = ({
  analytics,
  readiness,
  deviceCount = 0,
  mitigatedCount,
  activeMonitoring = false,
}) => {
  const analyticsData = analytics as any
  const criticalCount =
    analyticsData?.critical_incidents ??
    analyticsData?.severity_distribution?.Critical ??
    0
  const highCount =
    analyticsData?.high_incidents ??
    analyticsData?.severity_distribution?.High ??
    0
  const samplesCount =
    analyticsData?.total_samples ??
    analyticsData?.total_traffic_samples ??
    readiness?.detection_pipeline?.total_processed ??
    0
  const resolvedMitigations =
    typeof mitigatedCount === 'number'
      ? mitigatedCount
      : analyticsData?.mitigated_incidents ?? 0
  const latencyVal =
    analyticsData?.fast_inference_latency_ms ??
    analyticsData?.pipeline_latencies_ms?.average ??
    readiness?.ml_engine?.warmup_latency_ms

  const cards = [
    {
      title: 'Monitored Devices',
      value: formatNumber(deviceCount),
      subtitle: activeMonitoring ? '1 active capture session' : 'Passive inventory ready',
      icon: Cpu,
      color: 'cyan',
      glow: activeMonitoring,
    },
    {
      title: 'Active Threats',
      value: formatNumber(analyticsData?.total_incidents || 0),
      subtitle: `${criticalCount} critical · ${highCount} high`,
      icon: ShieldAlert,
      color: criticalCount > 0 ? 'crimson' : 'amber',
      glow: criticalCount > 0,
    },
    {
      title: 'Telemetry Samples',
      value: formatNumber(samplesCount),
      subtitle: `${readiness?.detection_pipeline?.attacks_detected || 0} attacks classified`,
      icon: Activity,
      color: 'blue',
      glow: false,
    },
    {
      title: 'ML Detection Latency',
      value: typeof latencyVal === 'number' && latencyVal > 0 ? formatLatencyMs(latencyVal) : 'Ready',
      subtitle: '2-Stage Calibrated XGBoost',
      icon: Zap,
      color: 'violet',
      glow: false,
    },
    {
      title: 'Mitigations Executed',
      value: formatNumber(resolvedMitigations),
      subtitle: 'Host firewall rules verified',
      icon: CheckCircle2,
      color: 'emerald',
      glow: false,
    },
  ]

  const colorStyles: Record<string, { iconColor: string; bg: string }> = {
    cyan: { iconColor: 'text-cyan-electric', bg: 'bg-cyan-electric/10' },
    crimson: { iconColor: 'text-crimson-threat', bg: 'bg-crimson-threat/10' },
    amber: { iconColor: 'text-amber-warning', bg: 'bg-amber-warning/10' },
    violet: { iconColor: 'text-violet-intelligence', bg: 'bg-violet-intelligence/10' },
    emerald: { iconColor: 'text-emerald-signal', bg: 'bg-emerald-signal/10' },
    blue: { iconColor: 'text-blue-400', bg: 'bg-blue-500/10' },
  }

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3.5">
      {cards.map((c) => {
        const Icon = c.icon
        const style = colorStyles[c.color] || colorStyles.cyan
        return (
          <Card
            key={c.title}
            variant="default"
            glowing={c.glow}
            glowColor={c.color === 'crimson' ? 'crimson' : 'cyan'}
            className="p-3.5 flex flex-col justify-between"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-mono text-text-muted uppercase tracking-wider">{c.title}</span>
              <div className={`p-1.5 rounded-md ${style.bg} ${style.iconColor}`}>
                <Icon className="w-3.5 h-3.5" />
              </div>
            </div>
            <div className="mt-2">
              <div className="text-xl font-display font-bold text-text-primary tabular-nums tracking-tight">
                {c.value}
              </div>
              <p className="text-[11px] font-mono text-text-secondary truncate mt-0.5">{c.subtitle}</p>
            </div>
          </Card>
        )
      })}
    </div>
  )
}
