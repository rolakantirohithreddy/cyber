import React, { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Play,
  Square,
  Radio,
  Activity,
  AlertCircle,
  Wifi,
  Terminal as TerminalIcon,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import {
  getMonitoringInterfacesApi,
  getMonitoringLogsApi,
  getMonitoringStatusApi,
  startMonitoringApi,
  stopMonitoringApi,
} from '@/services/api/monitoring'
import { listDevicesApi } from '@/services/api/devices'
import { useNotificationStore } from '@/stores/notificationStore'
import { formatNumber, formatPercent, formatTimeOnly } from '@/utils/formatters'

export const LiveMonitoringPage: React.FC = () => {
  const [searchParams] = useSearchParams()
  const queryClient = useQueryClient()
  const addToast = useNotificationStore((s) => s.addToast)

  const [targetIp, setTargetIp] = useState(searchParams.get('target') || '127.0.0.1')
  const [selectedIface, setSelectedIface] = useState('')
  const [actionError, setActionError] = useState<string | null>(null)

  const { data: status } = useQuery({
    queryKey: ['monitoring-status'],
    queryFn: getMonitoringStatusApi,
    refetchInterval: 4000,
  })

  const { data: interfaces = [] } = useQuery({
    queryKey: ['monitoring-interfaces'],
    queryFn: getMonitoringInterfacesApi,
    staleTime: 60000,
  })

  const { data: devices = [] } = useQuery({
    queryKey: ['devices'],
    queryFn: () => listDevicesApi(false),
    staleTime: 30000,
  })

  const { data: logs = [] } = useQuery({
    queryKey: ['monitoring-logs'],
    queryFn: getMonitoringLogsApi,
    refetchInterval: 3500,
  })

  useEffect(() => {
    const paramTarget = searchParams.get('target')
    if (paramTarget) setTargetIp(paramTarget)
  }, [searchParams])

  const isActive = Boolean(status?.monitoring_active ?? status?.active)

  const startMutation = useMutation({
    mutationFn: () =>
      startMonitoringApi({
        target_ip: targetIp.trim(),
        interface: selectedIface || undefined,
      }),
    onSuccess: (res) => {
      setActionError(null)
      queryClient.invalidateQueries({ queryKey: ['monitoring-status'] })
      queryClient.invalidateQueries({ queryKey: ['monitoring-logs'] })
      addToast({
        type: 'success',
        title: 'Live Monitoring Started',
        message: `Observing target ${res?.target_ip || targetIp.trim()}.`,
      })
    },
    onError: (err: any) => {
      const detail = err?.response?.data?.detail
      setActionError(typeof detail === 'string' ? detail : 'Could not start capture on that target.')
    },
  })

  const stopMutation = useMutation({
    mutationFn: () => stopMonitoringApi(status?.current_target_ip || status?.target_ip || targetIp),
    onSuccess: () => {
      setActionError(null)
      queryClient.invalidateQueries({ queryKey: ['monitoring-status'] })
      queryClient.invalidateQueries({ queryKey: ['monitoring-logs'] })
      addToast({
        type: 'info',
        title: 'Live Monitoring Stopped',
        message: 'Packet capture halted cleanly.',
      })
    },
    onError: (err: any) => {
      const detail = err?.response?.data?.detail
      setActionError(typeof detail === 'string' ? detail : 'Unable to stop active monitoring.')
    },
  })

  const latestFlow = status?.latest_flow_metrics
  const modeLabel =
    status?.mode === 'local'
      ? 'Local Capture'
      : status?.mode === 'arp_redirect'
      ? 'ARP Redirection'
      : status?.mode === 'external'
      ? 'Remote Telemetry'
      : latestFlow?.source_mode || 'Standby'

  return (
    <div className="space-y-6">
      {/* Control Card */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl prism-metric-violet text-white flex items-center justify-center">
              <Radio className="w-5 h-5" />
            </div>
            <div>
              <CardTitle>Packet Capture &amp; Flow Observation</CardTitle>
              <p className="text-xs text-text-secondary">
                Choose a target IP or network interface to stream live 39-feature windows into the AI detector.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Badge variant={isActive ? 'emerald' : 'default'} dot>
              {isActive ? 'Capturing Live' : 'Idle'}
            </Badge>
            <Badge variant="violet">{modeLabel}</Badge>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {actionError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-crimson-threat/10 border border-crimson-threat/30 text-xs sm:text-sm text-crimson-threat"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{actionError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
            <div className="md:col-span-4 space-y-1.5">
              <label className="text-xs font-semibold text-text-secondary">
                Target Device / IP Address
              </label>
              <Input
                value={targetIp}
                onChange={(e) => setTargetIp(e.target.value)}
                placeholder="127.0.0.1 or device LAN IP"
                className="font-mono"
              />
            </div>

            <div className="md:col-span-3 space-y-1.5">
              <label className="text-xs font-semibold text-text-secondary">
                Quick Select Discovered Device
              </label>
              <select
                value=""
                onChange={(e) => {
                  if (e.target.value) setTargetIp(e.target.value)
                }}
                className="w-full px-3.5 py-2.5 rounded-xl border border-border-subtle bg-canvas-secondary/60 text-sm text-text-primary"
              >
                <option value="">Choose detected device...</option>
                <option value="127.0.0.1">127.0.0.1 (Loopback / Local Lab)</option>
                {devices.map((d) => (
                  <option key={`${d.ip}-${d.mac}`} value={d.ip}>
                    {d.ip} — {d.nickname || d.hostname || d.device_type}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3 space-y-1.5">
              <label className="text-xs font-semibold text-text-secondary">
                Network Interface
              </label>
              <select
                value={selectedIface}
                onChange={(e) => setSelectedIface(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-border-subtle bg-canvas-secondary/60 text-sm text-text-primary"
              >
                <option value="">Auto-detect best interface</option>
                {interfaces.map((iface) => (
                  <option key={iface.name} value={iface.name}>
                    {iface.friendly_name || iface.description || iface.name}
                    {iface.ip || iface.ip_address ? ` (${iface.ip || iface.ip_address})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2 flex gap-2">
              {!isActive ? (
                <Button
                  variant="primary"
                  className="w-full"
                  isLoading={startMutation.isPending}
                  onClick={() => startMutation.mutate()}
                  leftIcon={<Play className="w-4 h-4" />}
                >
                  Start
                </Button>
              ) : (
                <Button
                  variant="danger"
                  className="w-full"
                  isLoading={stopMutation.isPending}
                  onClick={() => stopMutation.mutate()}
                  leftIcon={<Square className="w-4 h-4" />}
                >
                  Stop
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Live Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-5 space-y-1">
          <p className="text-xs font-semibold text-text-secondary uppercase tracking-wider">Target Monitored</p>
          <p className="font-mono text-lg font-extrabold text-text-primary">
            {status?.current_target_ip || status?.target_ip || 'None'}
          </p>
          <p className="text-xs text-text-muted">Active loop: {status?.capture_loop_alive ? 'Yes' : 'No'}</p>
        </Card>

        <Card className="p-5 space-y-1">
          <p className="text-xs font-semibold text-text-secondary uppercase tracking-wider">Packets Observed</p>
          <p className="font-display text-2xl font-extrabold text-violet-intelligence">
            {formatNumber(status?.packets_captured ?? status?.packets_seen_last_window ?? 0)}
          </p>
          <p className="text-xs text-text-muted">Last window counters</p>
        </Card>

        <Card className="p-5 space-y-1">
          <p className="text-xs font-semibold text-text-secondary uppercase tracking-wider">Observed Rate</p>
          <p className="font-display text-2xl font-extrabold text-prism-mint">
            {latestFlow?.rate_pps !== undefined ? `${formatNumber(latestFlow.rate_pps, 1)} pps` : '0 pps'}
          </p>
          <p className="text-xs text-text-muted">
            Avg size: {latestFlow?.avg_packet_bytes !== undefined ? `${latestFlow.avg_packet_bytes} B` : '—'}
          </p>
        </Card>

        <Card className="p-5 space-y-1">
          <p className="text-xs font-semibold text-text-secondary uppercase tracking-wider">Latest Prediction</p>
          <p className="font-display text-lg font-extrabold text-text-primary truncate">
            {latestFlow?.prediction || 'Waiting for flows'}
          </p>
          <p className="text-xs text-text-muted">
            {latestFlow?.confidence !== undefined ? `${formatPercent(latestFlow.confidence)} confidence` : 'No recent flow classified'}
          </p>
        </Card>
      </div>

      {/* Live Capture Activity Log */}
      <Card>
        <CardHeader>
          <CardTitle>
            <TerminalIcon className="w-4 h-4 text-violet-intelligence" />
            Capture Engine Log Stream
          </CardTitle>
          <Badge variant="default">{logs.length} entries</Badge>
        </CardHeader>
        <CardContent>
          <div className="rounded-2xl bg-[#191923] text-[#D6D4EC] p-4 max-h-80 overflow-y-auto font-mono text-xs space-y-1.5">
            {logs.length === 0 ? (
              <p className="text-[#A1A0B8]">
                No monitoring events logged yet. Start Live Monitoring above or run a Virtual Camera Lab flow test.
              </p>
            ) : (
              logs.map((entry, idx) => (
                <div key={idx} className="flex items-start gap-2.5">
                  <span className="text-[#A1A0B8] shrink-0">[{formatTimeOnly(entry.timestamp)}]</span>
                  <span
                    className={
                      entry.level === 'CRITICAL' || entry.level === 'ERROR'
                        ? 'text-[#FF7B93] font-bold'
                        : entry.level === 'WARNING'
                        ? 'text-[#FFA477] font-bold'
                        : 'text-[#50B5A4]'
                    }
                  >
                    {entry.level}
                  </span>
                  <span className="break-all">{entry.message}</span>
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
export default LiveMonitoringPage
