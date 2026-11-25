import React from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Activity,
  Cpu,
  Database,
  HardDrive,
  Radio,
  Bot,
  BrainCircuit,
  CheckCircle2,
  AlertTriangle,
  RotateCw,
  Server,
  Zap,
  Layers,
  Shield,
  Wifi,
} from 'lucide-react'
import { getSystemReadinessApi, getSystemVitalsApi } from '@/services/api/system'
import { realtimeManager } from '@/services/realtime/eventManager'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'

export const SystemVitalsPage: React.FC = () => {
  const {
    data: readiness,
    isRefetching: readinessRefetching,
    refetch: refetchReadiness,
    dataUpdatedAt,
  } = useQuery({
    queryKey: ['system-readiness'],
    queryFn: getSystemReadinessApi,
    refetchInterval: 5000,
  })

  const {
    data: vitals,
    isRefetching: vitalsRefetching,
    refetch: refetchVitals,
  } = useQuery({
    queryKey: ['system-vitals'],
    queryFn: getSystemVitalsApi,
    refetchInterval: 5000,
  })

  const isRefetching = readinessRefetching || vitalsRefetching
  const refetch = () => {
    refetchReadiness()
    refetchVitals()
  }

  const sseState = realtimeManager.getState()
  const recentEvents = realtimeManager.getHistory().slice(0, 8)

  const isDegraded = readiness ? readiness.status !== 'ready' : false
  const memUsedPercent = vitals?.host?.memory_percent ?? readiness?.system_resources?.memory_percent_used ?? null
  const memTotal = vitals?.host?.memory_total_mb ?? readiness?.system_resources?.memory_total_mb ?? null
  const memAvail = readiness?.system_resources?.memory_available_mb ?? null
  const memUsed = vitals?.host?.memory_used_mb ?? (memTotal != null && memAvail != null ? Math.max(0, memTotal - memAvail) : null)
  const cpuCores = vitals?.host?.cpu_cores ?? readiness?.system_resources?.cpu_count ?? null
  const diskFreeGb = vitals?.host?.disk_free_gb ?? readiness?.system_resources?.disk_free_gb ?? null
  const driverAvailable = Boolean(
    vitals?.capture_driver?.driver_available ??
      vitals?.capture_driver?.npcap_available ??
      readiness?.capture_driver?.driver_available ??
      readiness?.capture_driver?.npcap_available
  )

  return (
    <div className="space-y-6">
      {/* ── Page Header ──────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs uppercase tracking-widest text-cyan-electric">
              Overview
            </span>
            <span className="text-border-strong">/</span>
            <span className="text-xs text-text-muted">Host & Pipeline Telemetry</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-text-primary font-display flex items-center gap-3">
            <Activity className="w-6 h-6 text-cyan-electric" />
            System Vitals & Diagnostics
          </h1>
        </div>

        <div className="flex items-center gap-3">
          <Badge
            variant={isDegraded ? 'danger' : 'success'}
            className="font-mono text-xs gap-1.5 px-3 py-1"
          >
            <span className={`w-2 h-2 rounded-full ${isDegraded ? 'bg-crimson-threat animate-ping' : 'bg-emerald-signal'}`} />
            {isDegraded ? 'SYSTEM DEGRADED' : 'ALL ENGINES OPTIMAL'}
          </Badge>

          <Button
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isRefetching}
            className="gap-2 text-xs font-mono"
          >
            <RotateCw className={`w-3.5 h-3.5 ${isRefetching ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* ── Host Resource Gauges Strip ────────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* RAM Gauge */}
        <Card className="p-4 space-y-3 border-border-subtle">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono text-text-secondary uppercase">Memory (RAM)</span>
            <Cpu className="w-4 h-4 text-cyan-electric" />
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-bold font-mono text-text-primary">
              {memUsedPercent != null ? `${memUsedPercent}%` : 'Unavailable'}
            </span>
            <span className="text-xs font-mono text-text-muted">
              {memUsed != null && memTotal != null
                ? `${memUsed.toFixed(0)} / ${memTotal.toFixed(0)} MB`
                : 'Metrics unavailable'}
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-canvas-secondary overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                (memUsedPercent ?? 0) > 85
                  ? 'bg-crimson-threat'
                  : (memUsedPercent ?? 0) > 70
                  ? 'bg-amber-warning'
                  : 'bg-cyan-electric'
              }`}
              style={{ width: `${Math.min(100, memUsedPercent ?? 0)}%` }}
            />
          </div>
        </Card>

        {/* CPU Cores */}
        <Card className="p-4 space-y-3 border-border-subtle">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono text-text-secondary uppercase">Processor Cores</span>
            <Server className="w-4 h-4 text-violet-intelligence" />
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-bold font-mono text-text-primary">
              {cpuCores ?? 'Unavailable'}
            </span>
            <span className="text-xs font-mono text-emerald-signal font-bold">
              {vitals?.host?.cpu_percent != null ? `${vitals.host.cpu_percent}% LOAD` : 'LOGICAL CORES'}
            </span>
          </div>
          <p className="text-[11px] text-text-muted font-mono">
            {vitals?.host ? `${vitals.host.os} · Python ${vitals.host.python_version}` : 'Host runtime metrics'}
          </p>
        </Card>

        {/* Disk Space */}
        <Card className="p-4 space-y-3 border-border-subtle">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono text-text-secondary uppercase">Host Storage</span>
            <HardDrive className="w-4 h-4 text-emerald-signal" />
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-bold font-mono text-text-primary">
              {diskFreeGb != null ? `${diskFreeGb} GB` : 'Unavailable'}
            </span>
            <span className="text-xs font-mono text-text-muted">FREE SPACE</span>
          </div>
          <p className="text-[11px] text-text-muted font-mono">
            {vitals?.host?.disk_total_gb != null
              ? `${vitals.host.disk_used_gb} / ${vitals.host.disk_total_gb} GB used (${vitals.host.disk_percent ?? 0}%)`
              : 'Database & PCAP temporary storage'}
          </p>
        </Card>

        {/* Real-time SSE State */}
        <Card className="p-4 space-y-3 border-border-subtle">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono text-text-secondary uppercase">Real-Time Event Bus</span>
            <Radio className="w-4 h-4 text-cyan-electric" />
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-xl font-bold font-mono uppercase text-emerald-signal">
              {sseState}
            </span>
            <span className="text-xs font-mono text-text-muted">SSE STREAM</span>
          </div>
          <p className="text-[11px] text-text-muted font-mono">
            {vitals?.host?.uptime_seconds != null
              ? `Backend uptime: ${Math.round(vitals.host.uptime_seconds)}s`
              : 'Heartbeat interval 15s with auto-recovery'}
          </p>
        </Card>
      </div>

      {/* ── Subsystem Readiness Grid ───────────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* ML Inference Engine Status */}
        <Card>
          <CardHeader>
            <CardTitle>
              <BrainCircuit className="w-4 h-4 text-violet-intelligence" />
              Machine Learning Inference Architecture
            </CardTitle>
            <Badge variant="outline" className="text-xs font-mono text-emerald-signal border-emerald-signal/30">
              {readiness?.ml_engine?.ready ? 'MODELS READY' : 'DEGRADED'}
            </Badge>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-3 text-xs font-mono">
              <div className="p-3 rounded-lg bg-canvas-secondary border border-border-subtle">
                <span className="text-text-muted block mb-1">Feature Schema</span>
                <span className="text-text-primary font-bold text-sm">
                  {readiness?.ml_engine?.features_count ?? vitals?.ml_engine?.features_count ?? 39} Columns
                </span>
                <span className="text-[10px] text-text-secondary block mt-0.5">CICIoT2023 Validated</span>
              </div>

              <div className="p-3 rounded-lg bg-canvas-secondary border border-border-subtle">
                <span className="text-text-muted block mb-1">Stage 2 Taxonomy</span>
                <span className="text-text-primary font-bold text-sm">
                  {readiness?.ml_engine?.stage2_classes_count ?? vitals?.ml_engine?.stage2_classes_count ?? 33} Attack Classes
                </span>
                <span className="text-[10px] text-text-secondary block mt-0.5">Hierarchical Specialist</span>
              </div>

              <div className="p-3 rounded-lg bg-canvas-secondary border border-border-subtle">
                <span className="text-text-muted block mb-1">Warmup Latency</span>
                <span className="text-cyan-electric font-bold text-sm">
                  {readiness?.ml_engine?.warmup_latency_ms != null
                    ? `${readiness.ml_engine.warmup_latency_ms} ms`
                    : 'Unavailable'}
                </span>
                <span className="text-[10px] text-text-secondary block mt-0.5">Model load benchmark</span>
              </div>

              <div className="p-3 rounded-lg bg-canvas-secondary border border-border-subtle">
                <span className="text-text-muted block mb-1">Explainability Engine</span>
                <span className="text-violet-intelligence font-bold text-sm">TreeSHAP</span>
                <span className="text-[10px] text-text-secondary block mt-0.5">Exact local attributions</span>
              </div>
            </div>

            <div className="p-3 rounded-lg border border-border-subtle bg-canvas-secondary/50 text-xs font-mono flex items-center justify-between">
              <span className="text-text-secondary">Model Version Artifact:</span>
              <span className="text-text-primary font-semibold">
                {readiness?.ml_engine?.model_version || vitals?.ml_engine?.model_version || 'Unknown'}
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Database & Pipeline Queue Telemetry */}
        <Card>
          <CardHeader>
            <CardTitle>
              <Database className="w-4 h-4 text-cyan-electric" />
              Persistence &amp; Detection Queue Engine
            </CardTitle>
            <Badge variant="outline" className="text-xs font-mono text-cyan-electric border-cyan-electric/30">
              SQLITE &amp; WORKER
            </Badge>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-3 text-xs font-mono">
              <div className="p-3 rounded-lg bg-canvas-secondary border border-border-subtle">
                <span className="text-text-muted block mb-1">Database State</span>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-signal" />
                  <span className="text-text-primary font-bold">
                    {readiness?.database?.connected ? 'Connected' : 'Pending'}
                  </span>
                </div>
                <span className="text-[10px] text-text-muted block mt-1">
                  {vitals?.database?.counts
                    ? `${vitals.database.counts.incidents} incidents · ${vitals.database.counts.audit_logs} audit logs`
                    : 'SQLAlchemy ORM'}
                </span>
              </div>

              <div className="p-3 rounded-lg bg-canvas-secondary border border-border-subtle">
                <span className="text-text-muted block mb-1">Total Flows Processed</span>
                <span className="text-text-primary font-bold text-sm">
                  {readiness?.detection_pipeline?.total_processed?.toLocaleString() || '0'}
                </span>
                <span className="text-[10px] text-text-secondary block mt-0.5">Cumulative runtime</span>
              </div>

              <div className="p-3 rounded-lg bg-canvas-secondary border border-border-subtle">
                <span className="text-text-muted block mb-1">Attacks Identified</span>
                <span className="text-crimson-threat font-bold text-sm">
                  {readiness?.detection_pipeline?.attacks_detected?.toLocaleString() || '0'}
                </span>
                <span className="text-[10px] text-text-secondary block mt-0.5">Escalated to agents</span>
              </div>

              <div className="p-3 rounded-lg bg-canvas-secondary border border-border-subtle">
                <span className="text-text-muted block mb-1">Worker Queue Depth</span>
                <span className="text-text-primary font-bold text-sm">
                  {readiness?.detection_pipeline?.queue_size || 0} / 500
                </span>
                <span className="text-[10px] text-emerald-signal block mt-0.5">
                  {readiness?.detection_pipeline?.worker_alive ? 'Worker active' : 'Worker idle'}
                </span>
              </div>
            </div>

            <div className="p-3 rounded-lg border border-border-subtle bg-canvas-secondary/50 text-xs font-mono flex items-center justify-between">
              <span className="text-text-secondary">Capture Driver (Npcap):</span>
              <span className={driverAvailable ? 'text-emerald-signal font-semibold' : 'text-amber-warning font-semibold'}>
                {driverAvailable
                  ? `Active (${readiness?.capture_driver?.primary_interface || 'Npcap ready'})`
                  : 'Emulated / Loopback Fallback'}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ── Live Event Diagnostic Log ────────────────────────────────────── */}
      <Card>
        <CardHeader>
          <CardTitle>
            <Zap className="w-4 h-4 text-amber-warning" />
            Live SSE Bus Diagnostic Stream
          </CardTitle>
          <span className="text-xs font-mono text-text-muted">
            Last updated: {new Date(dataUpdatedAt).toLocaleTimeString()}
          </span>
        </CardHeader>
        <CardContent>
          {recentEvents.length === 0 ? (
            <div className="text-center py-6 text-xs font-mono text-text-muted">
              Waiting for incoming bus events...
            </div>
          ) : (
            <div className="space-y-2 font-mono text-xs max-h-56 overflow-y-auto">
              {recentEvents.map((evt) => (
                <div
                  key={evt.id}
                  className="p-2.5 rounded bg-canvas-secondary/80 border border-border-subtle flex items-center justify-between"
                >
                  <div className="flex items-center gap-3">
                    <span className="text-text-muted">#{evt.id}</span>
                    <Badge variant="outline" className="text-[10px] uppercase">
                      {evt.event_type}
                    </Badge>
                    <span className="text-text-primary">
                      {typeof evt.data === 'object' ? JSON.stringify(evt.data).slice(0, 90) : String(evt.data)}
                    </span>
                  </div>
                  <span className="text-[11px] text-text-muted">
                    {new Date(evt.timestamp).toLocaleTimeString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

export default SystemVitalsPage
