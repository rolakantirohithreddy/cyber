import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Camera,
  Play,
  Square,
  RotateCcw,
  Radio,
  ArrowRight,
  Terminal as TerminalIcon,
  HelpCircle,
  Wifi,
  ShieldAlert,
  Sparkles,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { XTermPanel } from '@/components/terminal/XTermPanel'
import {
  clearLabLogsApi,
  downloadLabLogsApi,
  execLabTerminalCommandApi,
  fetchCameraFrameSvgApi,
  getCameraSnapshotApi,
  getLabLogsApi,
  getLabSessionApi,
  restartCameraLabApi,
  startCameraLabApi,
  stopCameraLabApi,
  stopLabTestApi,
  triggerCameraTrafficApi,
} from '@/services/api/simulation'
import {
  getMonitoringStatusApi,
  startMonitoringApi,
  stopMonitoringApi,
} from '@/services/api/monitoring'
import { useNotificationStore } from '@/stores/notificationStore'
import { formatNumber, formatPercent, formatTimeOnly } from '@/utils/formatters'

const VERIFIED_SCENARIO_COMMANDS = [
  {
    id: 'benign_baseline',
    label: 'Normal Camera Traffic Baseline',
    command: 'kronos-lab baseline camera',
    description: 'Evaluates authentic baseline HTTP snapshot telemetry (expected Benign)',
  },
  {
    id: 'ddos_syn_burst',
    label: 'DDoS SYN Flood Burst',
    command: 'kronos-lab replay ddos',
    description: 'Bounded TCP SYN burst targeting virtual camera loopback port',
  },
  {
    id: 'udp_flood_test',
    label: 'UDP Reflection / Flood',
    command: 'kronos-lab replay udp-flood',
    description: 'Bounded high-rate UDP flood scenario against iot-cam-01',
  },
  {
    id: 'mirai_c2_simulation',
    label: 'Mirai Botnet Vector',
    command: 'kronos-lab replay mirai',
    description: 'Calibrated Mirai GRE flood profile & loopback burst',
  },
  {
    id: 'port_scan_probe',
    label: 'Port Scan Reconnaissance',
    command: 'kronos-lab replay recon',
    description: 'Multi-port TCP reconnaissance scan on camera service range',
  },
  {
    id: 'pcap_scenario_replay',
    label: '16-Packet PCAP Analysis Replay',
    command: 'kronos-lab replay pcap',
    description: 'Writes real bounded Scapy PCAP & analyzes flows end-to-end',
  },
]

export const VirtualLabPage: React.FC = () => {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const addToast = useNotificationStore((s) => s.addToast)

  const [terminalCmd, setTerminalCmd] = useState('kronos-lab help')
  const [selectedScenarioCmd, setSelectedScenarioCmd] = useState('kronos-lab replay ddos')
  const [lastExitCode, setLastExitCode] = useState<number | null>(null)
  const [frameSvg, setFrameSvg] = useState<string | null>(null)

  const { data: session } = useQuery({
    queryKey: ['lab-session'],
    queryFn: getLabSessionApi,
    refetchInterval: 2500,
  })

  const { data: snapshot } = useQuery({
    queryKey: ['camera-snapshot'],
    queryFn: getCameraSnapshotApi,
    refetchInterval: 3000,
  })

  const { data: deviceLogs } = useQuery({
    queryKey: ['lab-logs', 'device'],
    queryFn: () => getLabLogsApi('device'),
    refetchInterval: 2500,
  })

  const { data: testLogs } = useQuery({
    queryKey: ['lab-logs', 'test'],
    queryFn: () => getLabLogsApi('test'),
    refetchInterval: 2500,
  })

  const { data: monitoring } = useQuery({
    queryKey: ['monitoring-status'],
    queryFn: getMonitoringStatusApi,
    refetchInterval: 3500,
  })

  const cameraRunning = session?.device_process?.status === 'running'
  const testRunning = session?.test_process?.status === 'running'
  const camEndpoint = session?.endpoints?.[0]
  const monitoringActive = Boolean(monitoring?.monitoring_active ?? monitoring?.active)

  // Fetch authenticated live SVG frame directly from camera server while camera is online
  useEffect(() => {
    if (!cameraRunning) {
      setFrameSvg(null)
      return
    }
    let mounted = true
    const loadFrame = async () => {
      try {
        const svg = await fetchCameraFrameSvgApi()
        if (mounted && svg.includes('<svg')) setFrameSvg(svg)
      } catch {}
    }
    loadFrame()
    const id = setInterval(loadFrame, 3000)
    return () => {
      mounted = false
      clearInterval(id)
    }
  }, [cameraRunning])

  const startCamMutation = useMutation({
    mutationFn: startCameraLabApi,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['lab-session'] })
      queryClient.invalidateQueries({ queryKey: ['camera-snapshot'] })
      addToast({ type: 'success', title: 'Virtual Camera Started', message: 'iot-cam-01 is listening on loopback.' })
    },
  })

  const stopCamMutation = useMutation({
    mutationFn: stopCameraLabApi,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['lab-session'] })
      queryClient.invalidateQueries({ queryKey: ['camera-snapshot'] })
      addToast({ type: 'info', title: 'Virtual Camera Stopped', message: 'Loopback camera socket unbound.' })
    },
  })

  const restartCamMutation = useMutation({
    mutationFn: restartCameraLabApi,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['lab-session'] })
      queryClient.invalidateQueries({ queryKey: ['camera-snapshot'] })
    },
  })

  const normalTrafficMutation = useMutation({
    mutationFn: () => triggerCameraTrafficApi(4),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['lab-session'] })
      queryClient.invalidateQueries({ queryKey: ['camera-snapshot'] })
      queryClient.invalidateQueries({ queryKey: ['lab-logs'] })
      addToast({
        type: 'success',
        title: `Normal Traffic Evaluated (${res.detection?.prediction || 'Benign'})`,
        message: `${res.requests_sent} HTTP requests to camera classified cleanly.`,
      })
    },
    onError: (err: any) => {
      addToast({
        type: 'warning',
        title: 'Camera Offline',
        message: err?.response?.data?.detail || 'Start the Virtual IP Security Camera first.',
      })
    },
  })

  const execTerminalMutation = useMutation({
    mutationFn: execLabTerminalCommandApi,
    onSuccess: (res) => {
      setLastExitCode(res.exit_code)
      queryClient.invalidateQueries({ queryKey: ['lab-session'] })
      queryClient.invalidateQueries({ queryKey: ['camera-snapshot'] })
      queryClient.invalidateQueries({ queryKey: ['lab-logs'] })
      if (!res.accepted) {
        addToast({
          type: 'danger',
          title: `Command Rejected (exit ${res.exit_code})`,
          message: res.error || 'Command not permitted in KRONOS Lab allowlist.',
        })
      }
    },
  })

  const toggleMonitorMutation = useMutation({
    mutationFn: () =>
      monitoringActive
        ? stopMonitoringApi(monitoring?.current_target_ip || '127.0.0.1')
        : startMonitoringApi({ target_ip: '127.0.0.1' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['monitoring-status'] })
      addToast({
        type: 'info',
        title: monitoringActive ? 'Monitoring Paused' : 'Monitoring 127.0.0.1 Loopback',
        message: monitoringActive ? 'Stopped live interface capture.' : 'Observing loopback camera traffic.',
      })
    },
  })

  const handleRunCommand = async (cmd: string) => {
    await execTerminalMutation.mutateAsync(cmd)
  }

  const handleDownloadLog = async (channel: 'device' | 'test') => {
    const blob = await downloadLabLogsApi(channel)
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `kronos_${channel}_terminal.log`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-6">
      {/* ── SECTION 1: SINGLE-DEVICE VIRTUAL IP SECURITY CAMERA CARD ─────────── */}
      <Card>
        <CardHeader className="flex-wrap">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl prism-metric-violet text-white flex items-center justify-center shrink-0">
              <Camera className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle>Virtual IP Security Camera (iot-cam-01)</CardTitle>
                <Badge variant={cameraRunning ? 'emerald' : 'default'} dot>
                  {cameraRunning ? 'Online (127.0.0.1)' : 'Offline'}
                </Badge>
              </div>
              <p className="text-xs text-text-secondary mt-0.5">
                Dedicated loopback camera sandbox serving HTTP frames &amp; metadata for safe live testing.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!cameraRunning ? (
              <Button
                variant="primary"
                size="sm"
                isLoading={startCamMutation.isPending}
                onClick={() => startCamMutation.mutate()}
                leftIcon={<Play className="w-3.5 h-3.5" />}
              >
                Start Camera
              </Button>
            ) : (
              <>
                <Button
                  variant="mint"
                  size="sm"
                  isLoading={normalTrafficMutation.isPending}
                  onClick={() => normalTrafficMutation.mutate()}
                  leftIcon={<Sparkles className="w-3.5 h-3.5" />}
                >
                  Send Normal HTTP Traffic
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  isLoading={restartCamMutation.isPending}
                  onClick={() => restartCamMutation.mutate()}
                  leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
                >
                  Restart
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  isLoading={stopCamMutation.isPending}
                  onClick={() => stopCamMutation.mutate()}
                  leftIcon={<Square className="w-3.5 h-3.5" />}
                >
                  Stop
                </Button>
              </>
            )}

            <Button
              variant={monitoringActive ? 'outline' : 'secondary'}
              size="sm"
              isLoading={toggleMonitorMutation.isPending}
              onClick={() => toggleMonitorMutation.mutate()}
              leftIcon={<Radio className="w-3.5 h-3.5" />}
            >
              {monitoringActive ? 'Stop Monitor' : 'Monitor Loopback'}
            </Button>
          </div>
        </CardHeader>

        <CardContent className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          {/* Authentic Camera SVG Feed Output */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl overflow-hidden border border-border-subtle bg-[#191923] aspect-video flex items-center justify-center relative">
              {cameraRunning && frameSvg ? (
                <div
                  className="w-full h-full [&>svg]:w-full [&>svg]:h-full"
                  dangerouslySetInnerHTML={{ __html: frameSvg }}
                />
              ) : (
                <div className="text-center p-6 space-y-2 text-[#B6B5CC]">
                  <Camera className="w-8 h-8 mx-auto opacity-60" />
                  <p className="text-xs font-semibold">
                    {cameraRunning ? 'Loading camera feed...' : 'Camera offline — Click Start Camera to boot'}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Real Telemetry Counters */}
          <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-3.5">
            <div className="p-3.5 rounded-2xl bg-canvas-secondary border border-border-subtle">
              <p className="text-[11px] font-semibold text-text-secondary">Loopback Endpoint</p>
              <p className="font-mono text-xs sm:text-sm font-bold text-text-primary mt-1">
                {camEndpoint?.bind_address || snapshot?.bind_address || '127.0.0.1:18101'}
              </p>
            </div>
            <div className="p-3.5 rounded-2xl bg-canvas-secondary border border-border-subtle">
              <p className="text-[11px] font-semibold text-text-secondary">Camera Model</p>
              <p className="font-mono text-xs sm:text-sm font-bold text-text-primary mt-1">
                {snapshot?.info?.model || 'KRONOS-CAM-HD1'}
              </p>
            </div>
            <div className="p-3.5 rounded-2xl bg-canvas-secondary border border-border-subtle">
              <p className="text-[11px] font-semibold text-text-secondary">Heartbeats / Requests</p>
              <p className="font-display text-lg font-extrabold text-violet-intelligence mt-0.5">
                {formatNumber(session?.counters?.heartbeats || 0)} / {formatNumber(snapshot?.info?.requests_served ?? session?.counters?.requests_served ?? 0)}
              </p>
            </div>
            <div className="p-3.5 rounded-2xl bg-canvas-secondary border border-border-subtle">
              <p className="text-[11px] font-semibold text-text-secondary">Bytes Transmitted / Rx</p>
              <p className="font-mono text-xs sm:text-sm font-bold text-text-primary mt-1">
                {formatNumber(session?.counters?.tx_bytes || 0)}B / {formatNumber(session?.counters?.rx_bytes || 0)}B
              </p>
            </div>
            <div className="p-3.5 rounded-2xl bg-canvas-secondary border border-border-subtle">
              <p className="text-[11px] font-semibold text-text-secondary">Camera Uptime</p>
              <p className="font-mono text-xs sm:text-sm font-bold text-text-primary mt-1">
                {snapshot?.info?.uptime_seconds !== undefined ? `${snapshot.info.uptime_seconds}s` : 'Stopped'}
              </p>
            </div>
            <div className="p-3.5 rounded-2xl bg-canvas-secondary border border-border-subtle">
              <p className="text-[11px] font-semibold text-text-secondary">Loopback Capture</p>
              <p className="text-xs sm:text-sm font-bold mt-1 flex items-center gap-1.5">
                <Wifi className="w-3.5 h-3.5 text-emerald-signal" />
                {monitoringActive ? 'Observing Wire' : 'Standby'}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* ── SECTION 2: DUAL TRYHACKME-STYLE INTERACTIVE TERMINALS ────────────── */}
      <div className="space-y-4">
        {/* Compact Scenario Command Bar above Dual Terminals */}
        <Card className="p-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-violet-intelligence shrink-0">
              <TerminalIcon className="w-4 h-4" />
              <span>Allowlisted Security Scenario</span>
            </div>

            <div className="flex flex-col sm:flex-row flex-1 gap-2.5 min-w-0">
              <select
                aria-label="Select verified security scenario command"
                value={selectedScenarioCmd}
                onChange={(e) => {
                  setSelectedScenarioCmd(e.target.value)
                  setTerminalCmd(e.target.value)
                }}
                className="min-w-0 w-full flex-1 px-3.5 py-2 rounded-xl border border-border-subtle bg-canvas-secondary text-xs sm:text-sm text-text-primary"
              >
                {VERIFIED_SCENARIO_COMMANDS.map((sc) => (
                  <option key={sc.id} value={sc.command}>
                    {sc.label} — {sc.command}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-2 shrink-0">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    setTerminalCmd(selectedScenarioCmd)
                    handleRunCommand(selectedScenarioCmd)
                  }}
                  isLoading={execTerminalMutation.isPending}
                  leftIcon={<Play className="w-3.5 h-3.5" />}
                >
                  Run Scenario
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => handleRunCommand('kronos-lab help')}
                  leftIcon={<HelpCircle className="w-3.5 h-3.5" />}
                >
                  Help
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => handleRunCommand('kronos-lab status')}
                >
                  Status
                </Button>
                {testRunning && (
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => stopLabTestApi().then(() => queryClient.invalidateQueries({ queryKey: ['lab-session'] }))}
                    leftIcon={<Square className="w-3.5 h-3.5" />}
                  >
                    Stop Test
                  </Button>
                )}
              </div>
            </div>
          </div>
        </Card>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-stretch">
          {/* Left Terminal: Live Camera Daemon Stdout */}
          <XTermPanel
            channel="device"
            title="Camera Console (iot-cam-01)"
            subtitle="Live HTTP server requests, snapshot probes & byte telemetry"
            status={session?.device_process?.status || 'stopped'}
            lines={deviceLogs?.lines || []}
            onClear={() => clearLabLogsApi('device').then(() => queryClient.invalidateQueries({ queryKey: ['lab-logs', 'device'] }))}
            onDownload={() => handleDownloadLog('device')}
          />

          {/* Right Terminal: Interactive Security Testing Terminal */}
          <XTermPanel
            channel="test"
            title="Security Testing Terminal (kronos-lab)"
            subtitle="Interactive restricted CLI • Press Enter to execute"
            status={session?.test_process?.status || 'stopped'}
            interactive
            commandValue={terminalCmd}
            onCommandChange={setTerminalCmd}
            onSubmitCommand={handleRunCommand}
            isExecuting={execTerminalMutation.isPending}
            lastExitCode={lastExitCode ?? session?.test_process?.exit_code}
            lines={testLogs?.lines || []}
            onClear={() => clearLabLogsApi('test').then(() => queryClient.invalidateQueries({ queryKey: ['lab-logs', 'test'] }))}
            onDownload={() => handleDownloadLog('test')}
          />
        </div>
      </div>

      {/* ── SECTION 3: REAL ML DETECTION OUTPUTS (TRUTHFUL) ────────────────── */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="w-5 h-5 text-violet-intelligence" />
            <div>
              <CardTitle>Live Laboratory ML Detections</CardTitle>
              <p className="text-xs text-text-secondary">
                Shows the selected test scenario alongside the genuine model prediction—nothing artificially forced.
              </p>
            </div>
          </div>
          <Badge variant="violet">{session?.live_detections?.length || 0} recorded</Badge>
        </CardHeader>

        <CardContent className="p-0 overflow-x-auto">
          {!session?.live_detections || session.live_detections.length === 0 ? (
            <div className="p-8 text-center text-sm text-text-secondary">
              No laboratory evaluations recorded in this session yet. Start the camera and run a baseline or attack scenario above.
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-border-subtle text-[11px] font-bold uppercase tracking-wider text-text-secondary">
                  <th className="py-3 px-5">Selected Scenario</th>
                  <th className="py-3 px-4">Real Model Prediction</th>
                  <th className="py-3 px-4">Stage 1 / Stage 2</th>
                  <th className="py-3 px-4">Confidence</th>
                  <th className="py-3 px-4">Severity</th>
                  <th className="py-3 px-4">Time</th>
                  <th className="py-3 px-5 text-right">Investigation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {session.live_detections.map((det, idx) => (
                  <tr key={`${det.incident_id ?? 'benign'}-${idx}`} className="hover:bg-canvas-secondary/60">
                    <td className="py-3 px-5 font-mono text-xs text-text-secondary">
                      {det.selected_scenario || det.scenario || 'virtual_lab'}
                    </td>
                    <td className="py-3 px-4 font-display font-bold text-text-primary">
                      {det.prediction}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-text-secondary">
                      S1: {formatPercent(det.stage1_probability)} / S2: {formatPercent(det.stage2_probability)}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs font-bold text-text-primary">
                      {formatPercent(det.confidence)}
                    </td>
                    <td className="py-3 px-4">
                      <Badge variant="severity" severity={det.risk_label || 'Low'} dot />
                    </td>
                    <td className="py-3 px-4 text-xs text-text-muted">
                      {formatTimeOnly(det.timestamp)}
                    </td>
                    <td className="py-3 px-5 text-right">
                      {det.incident_id ? (
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={() => navigate(`/app/incidents/${det.incident_id}`)}
                          rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                        >
                          Incident #{det.incident_id}
                        </Button>
                      ) : (
                        <span className="text-xs text-emerald-signal font-semibold">Benign (No Alert)</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
export default VirtualLabPage
