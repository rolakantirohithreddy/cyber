import React from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Activity,
  BrainCircuit,
  Cpu,
  Database,
  HardDrive,
  Radio,
  RefreshCw,
  Server,
  Sparkles,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Skeleton } from '@/components/ui/Skeleton'
import { getSystemVitalsApi } from '@/services/api/system'
import { formatNumber } from '@/utils/formatters'

export const SystemVitalsPage: React.FC = () => {
  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ['system-vitals'],
    queryFn: getSystemVitalsApi,
    refetchInterval: 15000,
  })

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        <Skeleton className="h-48" />
        <Skeleton className="h-48" />
        <Skeleton className="h-48" />
      </div>
    )
  }

  if (isError || !data) {
    return (
      <Card className="p-8 text-center space-y-3">
        <p className="font-display text-base font-bold text-crimson-threat">
          Unable to load live system diagnostics
        </p>
        <p className="text-sm text-text-secondary">
          Ensure the FastAPI backend is reachable and retry.
        </p>
        <Button variant="primary" size="sm" onClick={() => refetch()}>
          Retry Vitals Check
        </Button>
      </Card>
    )
  }

  const host = data.host
  const ml = data.ml_engine
  const cap = data.capture_driver
  const llm = data.llm_provider
  const db = data.database

  const isGeminiReady =
    llm.provider === 'google_gemini' && llm.status === 'ready' && !llm.last_error

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-extrabold text-text-primary">
            System Vitals &amp; Engine Health
          </h2>
          <p className="text-xs sm:text-sm text-text-secondary">
            Live host hardware, ML engine status, Npcap capture driver, AI provider mode, and database metrics.
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => refetch()}
          isLoading={isFetching}
          leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
        >
          Refresh Vitals
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {/* Host Compute */}
        <Card>
          <CardHeader>
            <CardTitle>
              <Server className="w-4 h-4 text-violet-intelligence" />
              Host Environment
            </CardTitle>
            <Badge variant="violet">{host.os}</Badge>
          </CardHeader>
          <CardContent className="space-y-3 text-xs sm:text-sm">
            <div className="flex justify-between">
              <span className="text-text-secondary">Hostname</span>
              <span className="font-mono font-semibold text-text-primary">{host.hostname}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-text-secondary">CPU Usage ({host.cpu_cores ?? '—'} cores)</span>
              <span className="font-semibold text-text-primary">
                {host.cpu_percent !== null ? `${host.cpu_percent.toFixed(1)}%` : '—'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-text-secondary">Memory Used</span>
              <span className="font-semibold text-text-primary">
                {host.memory_percent !== null ? `${host.memory_percent.toFixed(1)}%` : '—'}{' '}
                {host.memory_total_mb ? `(${Math.round(host.memory_total_mb)} MB total)` : ''}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-text-secondary">Disk Free</span>
              <span className="font-semibold text-text-primary">
                {host.disk_free_gb !== null ? `${host.disk_free_gb.toFixed(1)} GB` : '—'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-text-secondary">Python Runtime</span>
              <span className="font-mono text-text-primary">{host.python_version}</span>
            </div>
          </CardContent>
        </Card>

        {/* ML Detection Engine */}
        <Card>
          <CardHeader>
            <CardTitle>
              <BrainCircuit className="w-4 h-4 text-prism-mint" />
              ML Detection Engine
            </CardTitle>
            <Badge variant={ml.ready ? 'emerald' : 'danger'}>
              {ml.ready ? 'Loaded' : 'Unavailable'}
            </Badge>
          </CardHeader>
          <CardContent className="space-y-3 text-xs sm:text-sm">
            <div className="flex justify-between">
              <span className="text-text-secondary">Model Version</span>
              <span className="font-mono font-semibold text-text-primary">{ml.model_version}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-text-secondary">Expected Features</span>
              <span className="font-semibold text-text-primary">{ml.features_count} CICIoT2023</span>
            </div>
            <div className="flex justify-between">
              <span className="text-text-secondary">Stage 2 Classes</span>
              <span className="font-semibold text-text-primary">{ml.stage2_classes_count} attack labels</span>
            </div>
            <div className="flex justify-between">
              <span className="text-text-secondary">Warmup Inference</span>
              <span className="font-semibold text-text-primary">
                {ml.warmup_latency_ms !== null ? `${ml.warmup_latency_ms.toFixed(2)} ms` : '—'}
              </span>
            </div>
            {ml.error && (
              <p className="text-xs text-crimson-threat bg-crimson-threat/10 p-2.5 rounded-xl">
                {ml.error}
              </p>
            )}
          </CardContent>
        </Card>

        {/* Packet Capture & Driver */}
        <Card>
          <CardHeader>
            <CardTitle>
              <Radio className="w-4 h-4 text-prism-blue" />
              Capture Driver &amp; Interface
            </CardTitle>
            <Badge variant={cap.npcap_available || cap.available ? 'emerald' : 'warning'}>
              {cap.npcap_available || cap.available ? 'Npcap Active' : 'Unavailable'}
            </Badge>
          </CardHeader>
          <CardContent className="space-y-3 text-xs sm:text-sm">
            <div className="flex justify-between gap-2">
              <span className="text-text-secondary shrink-0">Primary Interface</span>
              <span className="font-mono text-xs text-text-primary truncate max-w-[180px]" title={cap.primary_interface || undefined}>
                {cap.primary_interface || 'Auto / None'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-text-secondary">Live Capture State</span>
              <span className="font-semibold text-text-primary">
                {data.monitoring?.monitoring_active ? 'Capturing Packets' : 'Idle'}
              </span>
            </div>
            {cap.driver_notes && (
              <p className="text-xs text-text-secondary bg-canvas-secondary p-3 rounded-2xl leading-relaxed">
                {cap.driver_notes}
              </p>
            )}
          </CardContent>
        </Card>

        {/* AI Assistant Provider (Strict honesty) */}
        <Card>
          <CardHeader>
            <CardTitle>
              <Sparkles className="w-4 h-4 text-prism-orchid" />
              AI Assistant Provider
            </CardTitle>
            <Badge variant={isGeminiReady ? 'emerald' : 'warning'}>
              {isGeminiReady ? 'Google Gemini Live' : 'Offline Fallback Active'}
            </Badge>
          </CardHeader>
          <CardContent className="space-y-3 text-xs sm:text-sm">
            <div className="flex justify-between">
              <span className="text-text-secondary">Active Provider</span>
              <span className="font-mono font-semibold text-text-primary">{llm.provider}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-text-secondary">Configured Model</span>
              <span className="font-mono text-xs text-text-primary truncate max-w-[170px]">{llm.model}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-text-secondary">API Key Present</span>
              <span className="font-semibold text-text-primary">
                {llm.api_key_configured ? 'Yes' : 'No'}
              </span>
            </div>
            {llm.last_error && (
              <div className="p-3 rounded-2xl bg-prism-peach/18 border border-prism-peach/40 text-xs text-amber-warning">
                Fallback Reason: {llm.last_error}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Database & Latency */}
        <Card className="md:col-span-2">
          <CardHeader>
            <CardTitle>
              <Database className="w-4 h-4 text-violet-intelligence" />
              SQLite Record Totals &amp; Latency
            </CardTitle>
            <Badge variant="emerald">{db.status}</Badge>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
              {Object.entries(db.counts || {}).map(([k, v]) => (
                <div key={k} className="p-3.5 rounded-2xl bg-canvas-secondary border border-border-subtle">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary truncate">
                    {k.replace(/_/g, ' ')}
                  </p>
                  <p className="font-display text-xl font-extrabold text-text-primary mt-1">
                    {formatNumber(v)}
                  </p>
                </div>
              ))}
              <div className="p-3.5 rounded-2xl bg-canvas-secondary border border-border-subtle">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
                  Avg Pipeline
                </p>
                <p className="font-display text-xl font-extrabold text-violet-intelligence mt-1">
                  {db.avg_pipeline_latency_ms !== null ? `${db.avg_pipeline_latency_ms.toFixed(1)} ms` : '—'}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
