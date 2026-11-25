import React from 'react'
import { Activity, Cpu, Database, HardDrive, Bot, Radio, CheckCircle2, AlertTriangle } from 'lucide-react'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card'
import type { SystemReadiness } from '@/services/api/types'

interface SystemHealthWidgetProps {
  readiness?: SystemReadiness
  isLoading?: boolean
}

export const SystemHealthWidget: React.FC<SystemHealthWidgetProps> = ({
  readiness,
  isLoading = false,
}) => {
  const items = [
    {
      title: 'ML Detection Engine',
      value: readiness?.ml_engine.ready ? 'ONLINE (ACTIVE)' : 'INITIALIZING',
      subtitle: `${readiness?.ml_engine.features_count || 39} Features · 33 Classes`,
      status: readiness?.ml_engine.ready ? 'good' : 'bad',
      icon: Cpu,
    },
    {
      title: 'Packet Wire Driver',
      value:
        (readiness?.capture_driver?.driver_available ?? readiness?.capture_driver?.npcap_available)
          ? 'NPCAP HARDWARE'
          : 'PASSIVE / SIMULATED',
      subtitle: readiness?.capture_driver?.primary_interface || 'Passive wire observation fallback',
      status:
        (readiness?.capture_driver?.driver_available ?? readiness?.capture_driver?.npcap_available)
          ? 'good'
          : 'warning',
      icon: Radio,
    },
    {
      title: 'Database & Registry',
      value: readiness?.database?.connected ? 'SQLITE PERSISTENT' : 'DISCONNECTED',
      subtitle: readiness?.database?.engine ? `Engine: ${readiness.database.engine}` : 'Persistent SQLite store',
      status: readiness?.database?.connected ? 'good' : 'bad',
      icon: Database,
    },
    {
      title: 'Pipeline Worker Queue',
      value: `${readiness?.detection_pipeline?.queue_size ?? 0} ENQUEUED`,
      subtitle: readiness?.detection_pipeline?.worker_alive ? 'Worker thread active' : 'Worker stalled',
      status: readiness?.detection_pipeline?.worker_alive ? 'good' : 'bad',
      icon: Activity,
    },
    {
      title: 'AI SOC Intelligence',
      value: readiness?.llm_provider?.mode === 'gemini' ? 'GEMINI CONNECTED' : 'OFFLINE INTELLIGENCE',
      subtitle: 'Deterministic 6-Agent + Local KB',
      status: 'good',
      icon: Bot,
    },
    {
      title: 'Host Resources',
      value:
        typeof readiness?.system_resources?.memory_percent_used === 'number'
          ? `${readiness.system_resources.memory_percent_used}% RAM`
          : 'Metrics Unavailable',
      subtitle:
        typeof readiness?.system_resources?.disk_free_gb === 'number'
          ? `${readiness.system_resources.disk_free_gb} GB Disk Available`
          : 'Telemetry pending',
      status: typeof readiness?.system_resources?.memory_percent_used === 'number' ? 'good' : 'warning',
      icon: HardDrive,
    },
  ]

  return (
    <Card className="h-full flex flex-col">
      <CardHeader>
        <CardTitle>
          <Activity className="w-4 h-4 text-cyan-electric" />
          <span>System Vitals & Intelligence Subsystems</span>
        </CardTitle>
        <span className="text-[10px] font-mono text-emerald-signal flex items-center gap-1 font-semibold">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-signal animate-pulse" />
          <span>BACKEND ONLINE</span>
        </span>
      </CardHeader>

      <CardContent className="flex-1 p-3 grid grid-cols-2 md:grid-cols-3 gap-2.5">
        {items.map((item) => {
          const Icon = item.icon
          const isGood = item.status === 'good'
          const isWarning = item.status === 'warning'
          return (
            <div
              key={item.title}
              className="p-2.5 rounded-lg border border-border-subtle bg-canvas-secondary/70 flex flex-col justify-between"
            >
              <div className="flex items-center justify-between text-text-muted">
                <span className="text-[10px] font-mono uppercase tracking-wider">{item.title}</span>
                <Icon className="w-3.5 h-3.5" />
              </div>
              <div className="mt-2">
                <div
                  className={`text-xs font-mono font-bold tracking-tight truncate flex items-center gap-1.5 ${
                    isGood
                      ? 'text-text-primary'
                      : isWarning
                      ? 'text-amber-warning'
                      : 'text-crimson-threat'
                  }`}
                >
                  {isGood ? (
                    <CheckCircle2 className="w-3 h-3 text-emerald-signal shrink-0" />
                  ) : (
                    <AlertTriangle className="w-3 h-3 text-amber-warning shrink-0" />
                  )}
                  <span className="truncate">{item.value}</span>
                </div>
                <p className="text-[10px] font-mono text-text-muted truncate mt-0.5">{item.subtitle}</p>
              </div>
            </div>
          )
        })}
      </CardContent>
    </Card>
  )
}
