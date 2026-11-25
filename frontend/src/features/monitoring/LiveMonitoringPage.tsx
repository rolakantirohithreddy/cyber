import React, { useState, useEffect, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Radio,
  Play,
  Square,
  Network,
  Activity,
  Terminal,
  ShieldAlert,
  ArrowUpRight,
  RefreshCw,
  Sliders,
  CheckCircle2,
  AlertCircle,
  Clock,
  Layers,
  Pause,
  Trash2,
  Download,
  Search,
} from 'lucide-react'
import {
  getMonitoringStatusApi,
  getMonitoringInterfacesApi,
  startMonitoringApi,
  stopMonitoringApi,
  getMonitoringLogsApi,
} from '@/services/api/monitoring'
import { listDevicesApi } from '@/services/api/devices'
import type { MonitoringStatus, NetworkInterface, MonitoringLogEntry } from '@/services/api/types'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Input } from '@/components/ui/Input'
import { PageIntroBanner, GlossaryTerm } from '@/components/ui/GlossaryTerm'
import { cn } from '@/utils/cn'
import { formatBytes, formatTimestamp } from '@/utils/formatters'
import { useNotificationStore } from '@/stores/notificationStore'
import { useEventStream } from '@/services/realtime/eventManager'

export const LiveMonitoringPage: React.FC = () => {
  const [searchParams] = useSearchParams()
  const queryClient = useQueryClient()
  const { addToast } = useNotificationStore()
  const initialTarget = searchParams.get('target') || ''

  // Form State
  const [targetIp, setTargetIp] = useState(initialTarget)
  const [gatewayIp, setGatewayIp] = useState('')
  const [selectedInterface, setSelectedInterface] = useState<string>('')
  const [autoScroll, setAutoScroll] = useState(true)
  const [isPaused, setIsPaused] = useState(false)
  const [logFilter, setLogFilter] = useState('')
  const [localLogs, setLocalLogs] = useState<MonitoringLogEntry[]>([])

  const terminalBottomRef = useRef<HTMLDivElement>(null)

  // Queries
  const { data: status, refetch: refetchStatus } = useQuery({
    queryKey: ['monitoring-status'],
    queryFn: getMonitoringStatusApi,
    refetchInterval: 3000,
  })

  const { data: interfaces = [] } = useQuery({
    queryKey: ['monitoring-interfaces'],
    queryFn: getMonitoringInterfacesApi,
  })

  const { data: devices = [] } = useQuery({
    queryKey: ['devices'],
    queryFn: () => listDevicesApi(false),
  })

  const { data: serverLogs = [] } = useQuery({
    queryKey: ['monitoring-logs'],
    queryFn: getMonitoringLogsApi,
    refetchInterval: isPaused ? false : 3000,
  })

  // Synchronize incoming server logs
  useEffect(() => {
    if (serverLogs.length > 0 && !isPaused) {
      setLocalLogs(serverLogs)
    }
  }, [serverLogs, isPaused])

  // Listen to live SSE traffic events
  useEventStream('traffic', (event) => {
    if (isPaused) return
    const newEntry: MonitoringLogEntry = {
      timestamp: event.data?.timestamp || new Date().toISOString(),
      level: 'INFO',
      message: `[WIRE] Flow from ${event.data?.source_ip || 'unknown'} -> Rate: ${
        event.data?.packet_rate ?? '0'
      } pps | Pred: ${event.data?.prediction ?? 'Normal'}`,
      source_ip: event.data?.source_ip,
    }
    setLocalLogs((prev) => [...prev.slice(-300), newEntry])
  })

  // Auto-scroll terminal
  useEffect(() => {
    if (autoScroll && !isPaused) {
      terminalBottomRef.current?.scrollIntoView({ behavior: 'smooth' })
    }
  }, [localLogs, autoScroll, isPaused])

  // Set default interface if not selected
  useEffect(() => {
    if (!selectedInterface && interfaces.length > 0) {
      const activeIf = interfaces.find((i) => i.is_up) || interfaces[0]
      setSelectedInterface(activeIf.name)
    }
  }, [interfaces, selectedInterface])

  // Start Mutation
  const startMutation = useMutation({
    mutationFn: () =>
      startMonitoringApi({
        target_ip: targetIp.trim(),
        gateway_ip: gatewayIp.trim() ? gatewayIp.trim() : null,
        interface: selectedInterface || null,
      }),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['monitoring-status'] })
      addToast({
        title: 'Wire Capture Active',
        message: data.message || `Monitoring engaged on target ${targetIp}`,
        type: 'success',
      })
    },
    onError: (err: any) => {
      addToast({
        title: 'Capture Failed to Start',
        message: err.response?.data?.detail || err.message || 'Check Npcap driver and target IP.',
        type: 'danger',
      })
    },
  })

  // Stop Mutation
  const stopMutation = useMutation({
    mutationFn: () => stopMonitoringApi(targetIp || null),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['monitoring-status'] })
      addToast({
        title: 'Capture Stopped',
        message: data.message || 'Network sniffer halted gracefully.',
        type: 'info',
      })
    },
    onError: (err: any) => {
      addToast({
        title: 'Failed to Stop',
        message: err.message || 'Error sending stop signal to sniffer.',
        type: 'danger',
      })
    },
  })

  const isCapturing =
    status?.capture_loop_alive ??
    status?.monitoring_active ??
    status?.is_capturing ??
    false
  const activeTarget = status?.current_target_ip ?? status?.target_ip ?? targetIp

  const filteredLogs = localLogs.filter((entry) => {
    if (!logFilter) return true
    return (
      entry.message.toLowerCase().includes(logFilter.toLowerCase()) ||
      (entry.source_ip && entry.source_ip.includes(logFilter)) ||
      entry.level.toLowerCase().includes(logFilter.toLowerCase())
    )
  })

  return (
    <div className="space-y-6 max-w-[1720px] mx-auto">
      <PageIntroBanner
        title="Live Monitoring"
        dataKind="live"
        safetyNote="Passive traffic metadata capture (does not block devices automatically)"
        description="Choose a network interface and device address to start real-time observation. KRONOS groups packets into network flows and runs live XGBoost detection as traffic arrives."
        nextAction="Pick 127.0.0.1 (for local tests) or a network device IP, then click Start Live Monitoring."
      >
        <div className="flex items-center gap-3">
          <GlossaryTerm termKey="network flow" label="What is Network Flow?" className="text-xs text-text-secondary" />
          {isCapturing ? (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-cyan-electric/10 border border-cyan-electric/40 text-cyan-electric font-mono text-xs animate-pulse">
              <span className="w-2 h-2 rounded-full bg-cyan-electric" />
              <span>CAPTURING: {activeTarget}</span>
            </div>
          ) : (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-canvas-secondary border border-border-subtle text-text-muted font-mono text-xs">
              <span className="w-2 h-2 rounded-full bg-text-muted" />
              <span>IDLE — STANDBY</span>
            </div>
          )}
        </div>
      </PageIntroBanner>

      {/* Control Panel & Config */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Capture Controller */}
        <Card className="p-5 lg:col-span-1 space-y-5">
          <div className="flex items-center justify-between border-b border-border-subtle pb-3">
            <h2 className="text-sm font-semibold text-text-primary flex items-center gap-2">
              <Sliders className="w-4 h-4 text-cyan-electric" />
              Capture Parameters
            </h2>
            <Badge variant={isCapturing ? 'success' : 'neutral'}>
              {isCapturing ? 'Engaged' : 'Standby'}
            </Badge>
          </div>

          <div className="space-y-4 text-xs">
            {/* Target IP */}
            <div>
              <label className="block font-mono text-text-muted uppercase tracking-wider mb-1">
                Target Device IP
              </label>
              <div className="space-y-1.5">
                <Input
                  value={targetIp}
                  onChange={(e) => setTargetIp(e.target.value)}
                  placeholder="127.0.0.1 or LAN IP"
                  disabled={isCapturing}
                  className="font-mono"
                />
                {!isCapturing && (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[10px] text-text-muted">Quick Pick:</span>
                    <button
                      type="button"
                      onClick={() => setTargetIp('127.0.0.1')}
                      className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-canvas-secondary border border-border-subtle hover:border-cyan-electric text-cyan-electric"
                    >
                      127.0.0.1 (Lab Loopback)
                    </button>
                    {devices.slice(0, 2).map((d) => (
                      <button
                        key={d.ip || d.ip_address}
                        type="button"
                        onClick={() => setTargetIp(d.ip || d.ip_address || '')}
                        className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-canvas-secondary border border-border-subtle hover:border-cyan-electric text-cyan-electric"
                      >
                        {d.hostname || d.ip || d.ip_address}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Gateway IP */}
            <div>
              <label className="block font-mono text-text-muted uppercase tracking-wider mb-1">
                Gateway IP (Optional)
              </label>
              <Input
                value={gatewayIp}
                onChange={(e) => setGatewayIp(e.target.value)}
                placeholder="Auto-detected if empty"
                disabled={isCapturing}
                className="font-mono"
              />
            </div>

            {/* Network Interface */}
            <div>
              <label className="block font-mono text-text-muted uppercase tracking-wider mb-1">
                Capture Interface
              </label>
              <select
                value={selectedInterface}
                onChange={(e) => setSelectedInterface(e.target.value)}
                disabled={isCapturing}
                aria-label="Capture Interface"
                className="w-full bg-canvas-secondary border border-border-subtle rounded-lg text-xs px-3 py-2 text-text-primary focus:outline-none focus:border-cyan-electric"
              >
                {interfaces.map((iface) => (
                  <option key={iface.name} value={iface.name}>
                    {iface.friendly_name || iface.name} ({iface.ip_address || iface.ip || 'No IP'})
                  </option>
                ))}
                {interfaces.length === 0 && (
                  <option value="">Default Loopback / Npcap Adapter</option>
                )}
              </select>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="pt-3 border-t border-border-subtle space-y-2">
            {!isCapturing ? (
              <Button
                variant="primary"
                className="w-full justify-center"
                onClick={() => startMutation.mutate()}
                disabled={!targetIp || startMutation.isPending}
                icon={<Play className="w-4 h-4 fill-current" />}
              >
                {startMutation.isPending ? 'Arming Sniffer...' : 'Start Real-time Sniffer'}
              </Button>
            ) : (
              <Button
                variant="danger"
                className="w-full justify-center"
                onClick={() => stopMutation.mutate()}
                disabled={stopMutation.isPending}
                icon={<Square className="w-4 h-4 fill-current" />}
              >
                {stopMutation.isPending ? 'Halting...' : 'Stop Wire Capture'}
              </Button>
            )}

            <p className="text-[11px] text-slate-500 text-center">
              Targeted capture only. Operates in isolated laboratory / authorized scopes.
            </p>
          </div>
        </Card>

        {/* Right Column: Live Telemetry Gauges */}
        <div className="lg:col-span-2 space-y-4">
          {/* Capture Gauges — purely observed metrics (zero fabricated values) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <Card className="p-4">
              <div className="text-xs font-mono text-text-muted uppercase">Packets Captured</div>
              <div className="text-2xl font-bold font-mono text-cyan-electric mt-1 tabular-nums">
                {(status?.packets_captured ?? 0).toLocaleString()}
              </div>
              <div className="text-[11px] text-text-muted mt-0.5">
                Last window: {status?.packets_seen_last_window ?? 0} pkts
              </div>
            </Card>

            <Card className="p-4">
              <div className="text-xs font-mono text-text-muted uppercase">Observed Volume</div>
              <div className="text-2xl font-bold font-mono text-text-primary mt-1 tabular-nums">
                {formatBytes(status?.bytes_captured ?? 0)}
              </div>
              <div className="text-[11px] text-text-muted mt-0.5">From parsed flows</div>
            </Card>

            <Card className="p-4">
              <div className="text-xs font-mono text-text-muted uppercase">Attacks Flagged</div>
              <div className="text-2xl font-bold font-mono text-crimson-threat mt-1 tabular-nums">
                {(status?.attacks_detected ?? 0).toLocaleString()}
              </div>
              <div className="text-[11px] text-text-muted mt-0.5">By XGBoost Stage 1/2</div>
            </Card>

            <Card className="p-4">
              <div className="text-xs font-mono text-text-muted uppercase">Last Cycle Flows</div>
              <div className="text-2xl font-bold font-mono text-emerald-signal mt-1 tabular-nums">
                {status?.active_flows_count ?? 0}
              </div>
              <div className="text-[11px] text-text-muted mt-0.5">
                {status?.last_cycle_at
                  ? `Updated ${new Date(status.last_cycle_at).toLocaleTimeString()}`
                  : 'Waiting for capture cycle'}
              </div>
            </Card>
          </div>

          {/* Real Observed Flow Feature Telemetry */}
          <Card className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="text-xs font-semibold text-text-primary uppercase tracking-wider font-mono flex items-center gap-2">
                <Activity className="w-3.5 h-3.5 text-cyan-electric" />
                Observed Flow Feature Telemetry
              </h3>
              <span className="text-[11px] font-mono text-text-muted">
                {status?.latest_flow_metrics?.source_mode
                  ? `Source: ${status.latest_flow_metrics.source_mode}`
                  : '39-Feature CICIoT2023 Extractor'}
              </span>
            </div>

            {status?.latest_flow_metrics ? (
              <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 text-center">
                <div className="p-2 rounded bg-canvas-secondary border border-border-subtle">
                  <div className="text-[10px] text-text-muted font-mono">PACKET RATE</div>
                  <div className="font-mono text-xs text-text-primary mt-0.5">
                    {status.latest_flow_metrics.rate_pps ?? 0} pps
                  </div>
                </div>
                <div className="p-2 rounded bg-canvas-secondary border border-border-subtle">
                  <div className="text-[10px] text-text-muted font-mono">MEAN IAT</div>
                  <div className="font-mono text-xs text-text-primary mt-0.5">
                    {((status.latest_flow_metrics.iat_seconds ?? 0) * 1000).toFixed(2)} ms
                  </div>
                </div>
                <div className="p-2 rounded bg-canvas-secondary border border-border-subtle">
                  <div className="text-[10px] text-text-muted font-mono">AVG PKT SIZE</div>
                  <div className="font-mono text-xs text-text-primary mt-0.5">
                    {status.latest_flow_metrics.avg_packet_bytes ?? 0} B
                  </div>
                </div>
                <div className="p-2 rounded bg-canvas-secondary border border-border-subtle">
                  <div className="text-[10px] text-text-muted font-mono">SYN INDICATOR</div>
                  <div className="font-mono text-xs text-text-primary mt-0.5">
                    {status.latest_flow_metrics.syn_flag_indicator ?? 0}
                  </div>
                </div>
                <div className="p-2 rounded bg-canvas-secondary border border-border-subtle">
                  <div className="text-[10px] text-text-muted font-mono">LAST CLASS</div>
                  <div className="font-mono text-xs text-cyan-electric mt-0.5 truncate">
                    {status.latest_flow_metrics.prediction || 'N/A'}
                  </div>
                </div>
                <div className="p-2 rounded bg-canvas-secondary border border-border-subtle">
                  <div className="text-[10px] text-text-muted font-mono">CONFIDENCE</div>
                  <div className="font-mono text-xs text-emerald-signal mt-0.5">
                    {status.latest_flow_metrics.confidence != null
                      ? `${(status.latest_flow_metrics.confidence * 100).toFixed(1)}%`
                      : 'N/A'}
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-lg border border-dashed border-border-subtle bg-canvas-secondary/40 text-center text-xs font-mono text-text-muted">
                {isCapturing
                  ? `Listening on ${status?.selected_interface || 'adapter'} for packets matching ${activeTarget}. No completed flow features observed yet.`
                  : 'Start live capture (e.g. target 127.0.0.1 with Virtual IoT Lab or a LAN device IP) to observe real extracted features.'}
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* Terminal Wire Log Console (intentional terminal viewport) */}
      <Card className="border-border-strong overflow-hidden">
        <div className="bg-canvas-secondary px-4 py-2.5 border-b border-border-subtle flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-cyan-electric" />
            <span className="font-mono text-xs text-text-primary font-semibold">
              Live Observation Event Log
            </span>
            <span className="text-[11px] text-text-muted font-mono">
              ({filteredLogs.length} events buffered)
            </span>
          </div>

          <div className="flex items-center gap-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-text-muted" />
              <input
                type="text"
                value={logFilter}
                onChange={(e) => setLogFilter(e.target.value)}
                placeholder="Filter events..."
                className="pl-7 pr-2 py-1 bg-canvas-primary border border-border-subtle rounded text-xs text-text-primary placeholder:text-text-muted w-36 focus:w-48 transition-all focus:outline-none focus:border-violet-intelligence"
              />
            </div>

            <button
              type="button"
              onClick={() => setIsPaused(!isPaused)}
              className={cn(
                'text-xs font-mono flex items-center gap-1 px-2 py-1 rounded transition-colors',
                isPaused
                  ? 'bg-amber-warning/15 text-amber-warning border border-amber-warning/40'
                  : 'text-text-secondary hover:text-text-primary'
              )}
            >
              {isPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
              <span>{isPaused ? 'RESUME' : 'PAUSE'}</span>
            </button>

            <label className="flex items-center gap-1.5 text-xs text-text-secondary cursor-pointer">
              <input
                type="checkbox"
                checked={autoScroll}
                onChange={(e) => setAutoScroll(e.target.checked)}
                className="rounded border-border-strong focus:ring-0"
              />
              <span className="font-mono text-[11px]">Auto-scroll</span>
            </label>

            <button
              type="button"
              onClick={() => setLocalLogs([])}
              className="text-text-muted hover:text-text-primary p-1"
              title="Clear log buffer"
              aria-label="Clear log buffer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="p-4 font-mono text-xs h-[340px] overflow-y-auto space-y-1 bg-[#0b101d] text-slate-200 select-text">
          {filteredLogs.length === 0 ? (
            <div className="text-slate-400 italic py-8 text-center">
              No wire events logged yet. Start live monitoring to observe real packet flows and detections.
            </div>
          ) : (
            filteredLogs.map((entry, idx) => {
              const isThreat =
                entry.level === 'WARNING' ||
                entry.level === 'CRITICAL' ||
                entry.message.includes('ATTACK') ||
                entry.message.includes('Attack')

              return (
                <div
                  key={idx}
                  className={cn(
                    'flex items-start gap-3 py-0.5 leading-relaxed',
                    isThreat && 'text-rose-300 bg-rose-950/30 px-1 rounded'
                  )}
                >
                  <span className="text-slate-400 shrink-0 text-[11px]">
                    {entry.timestamp ? entry.timestamp.slice(11, 19) : '--:--:--'}
                  </span>
                  <span
                    className={cn(
                      'text-[10px] px-1 rounded uppercase font-bold shrink-0',
                      entry.level === 'CRITICAL'
                        ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                        : entry.level === 'WARNING'
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                        : 'bg-slate-800 text-slate-300'
                    )}
                  >
                    {entry.level}
                  </span>
                  <span className="break-all">{entry.message}</span>
                </div>
              )
            })
          )}
          <div ref={terminalBottomRef} />
        </div>
      </Card>
    </div>
  )
}
export default LiveMonitoringPage