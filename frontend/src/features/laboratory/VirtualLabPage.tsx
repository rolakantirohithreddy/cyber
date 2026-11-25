import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Download,
  FlaskConical,
  Link2,
  Play,
  Radio,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Square,
  Terminal,
  Trash2,
} from 'lucide-react'
import {
  clearLabLogsApi,
  downloadLabLogsApi,
  getLabSessionApi,
  restartLabProcessesApi,
  startLabProcessesApi,
  startLabTestApi,
  stopLabProcessesApi,
  stopLabTestApi,
} from '@/services/api/simulation'
import { getMonitoringStatusApi, startMonitoringApi, stopMonitoringApi } from '@/services/api/monitoring'
import { listIncidentsApi } from '@/services/api/incidents'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { GlossaryTerm, PageIntroBanner } from '@/components/ui/GlossaryTerm'
import { XTermPanel } from '@/components/terminal/XTermPanel'
import { useNotificationStore } from '@/stores/notificationStore'
import { useAuthStore } from '@/stores/authStore'
import { formatPercent, formatTimeAgo, getSeverityVariant } from '@/utils/formatters'

const SCENARIO_OPTIONS: Array<{ id: string; label: string; description: string }> = [
  { id: 'benign_baseline', label: 'Benign Baseline Telemetry', description: 'Spaced HTTP telemetry checks verifying normal baseline' },
  { id: 'ddos_syn_burst', label: 'DDoS SYN Burst (Bounded)', description: 'Controlled TCP SYN burst on loopback + Stage 1/2 classification' },
  { id: 'udp_flood_test', label: 'UDP Flood Burst (Bounded)', description: 'Controlled loopback UDP burst + TreeSHAP attribution' },
  { id: 'port_scan_probe', label: 'Reconnaissance Port Probe', description: 'Sequential TCP port sweep across active lab endpoints' },
  { id: 'mirai_c2_simulation', label: 'Mirai C2 UDP Pattern', description: 'Mirai botnet UDP vector test strictly on loopback' },
  { id: 'pcap_scenario_replay', label: 'Offline Loopback PCAP Replay', description: 'Generates & parses a bounded loopback capture via Scapy + XGBoost' },
]

export const VirtualLabPage: React.FC = () => {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { addToast } = useNotificationStore()
  const { user } = useAuthStore()

  const [selectedScenario, setSelectedScenario] = useState<string>('benign_baseline')
  const [burstCount, setBurstCount] = useState<number>(6)
  const [deviceClearNonce, setDeviceClearNonce] = useState<number>(0)
  const [testClearNonce, setTestClearNonce] = useState<number>(0)

  const { data: session, isError: isSessionError, error: sessionError, refetch: refetchSession } = useQuery({
    queryKey: ['lab-session'],
    queryFn: getLabSessionApi,
    refetchInterval: 2500,
  })

  const { data: monitoringStatus, refetch: refetchMonitoring } = useQuery({
    queryKey: ['monitoring-status'],
    queryFn: getMonitoringStatusApi,
    refetchInterval: 3000,
  })

  const { data: labIncidents = [], refetch: refetchLabIncidents } = useQuery({
    queryKey: ['incidents', 'virtual_lab'],
    queryFn: () => listIncidentsApi({ source: 'virtual_lab', limit: 15 }),
    refetchInterval: 4000,
  })

  const devicesRunning = session?.device_process?.status === 'running'
  const testRunning = session?.test_process?.status === 'running'
  const monitoringActive = Boolean(monitoringStatus?.capture_loop_alive || monitoringStatus?.monitoring_active)

  const startDevicesMutation = useMutation({
    mutationFn: startLabProcessesApi,
    onSuccess: () => {
      refetchSession()
      addToast({ title: 'Simulator Started', message: 'Virtual IoT loopback endpoints initialized.', type: 'success' })
    },
    onError: (err: any) => addToast({ title: 'Start Failed', message: err.message, type: 'danger' }),
  })

  const stopDevicesMutation = useMutation({
    mutationFn: stopLabProcessesApi,
    onSuccess: () => {
      refetchSession()
      addToast({ title: 'Simulator Stopped', message: 'Virtual IoT simulator processes terminated.', type: 'info' })
    },
    onError: (err: any) => addToast({ title: 'Stop Failed', message: err.message, type: 'danger' }),
  })

  const restartDevicesMutation = useMutation({
    mutationFn: restartLabProcessesApi,
    onSuccess: () => {
      refetchSession()
      addToast({ title: 'Simulator Restarted', message: 'Virtual IoT loopback endpoints restarted cleanly.', type: 'success' })
    },
    onError: (err: any) => addToast({ title: 'Restart Failed', message: err.message, type: 'danger' }),
  })

  const startTestMutation = useMutation({
    mutationFn: () => startLabTestApi({ scenario: selectedScenario, count: burstCount }),
    onSuccess: () => {
      refetchSession()
      setTimeout(() => refetchLabIncidents(), 1500)
      addToast({ title: 'Security Test Started', message: `Running bounded scenario '${selectedScenario}'.`, type: 'info' })
    },
    onError: (err: any) => addToast({ title: 'Test Launch Failed', message: err.message, type: 'danger' }),
  })

  const stopTestMutation = useMutation({
    mutationFn: stopLabTestApi,
    onSuccess: () => {
      refetchSession()
      addToast({ title: 'Test Stopped', message: 'Security test process halted.', type: 'warning' })
    },
    onError: (err: any) => addToast({ title: 'Stop Test Failed', message: err.message, type: 'danger' }),
  })

  const toggleMonitoringMutation = useMutation({
    mutationFn: () =>
      monitoringActive
        ? stopMonitoringApi(monitoringStatus?.current_target_ip || '127.0.0.1')
        : startMonitoringApi({ target_ip: '127.0.0.1' }),
    onSuccess: () => {
      refetchMonitoring()
      queryClient.invalidateQueries({ queryKey: ['monitoring-status'] })
      addToast({
        title: monitoringActive ? 'Loopback Capture Stopped' : 'Loopback Capture Started',
        message: monitoringActive
          ? 'Stopped live loopback capture.'
          : 'Monitoring loopback traffic on 127.0.0.1.',
        type: 'info',
      })
    },
    onError: (err: any) => addToast({ title: 'Monitoring Error', message: err.message, type: 'danger' }),
  })

  const handleClearLogs = async (channel: 'device' | 'test') => {
    try {
      await clearLabLogsApi(channel)
      if (channel === 'device') setDeviceClearNonce((n) => n + 1)
      else setTestClearNonce((n) => n + 1)
      refetchSession()
    } catch (err: any) {
      addToast({ title: 'Clear Failed', message: err.message, type: 'danger' })
    }
  }

  const handleDownloadLogs = async (channel: 'device' | 'test') => {
    try {
      const blob = await downloadLabLogsApi(channel)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `kronos_${channel}_lab_${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.log`
      a.click()
      URL.revokeObjectURL(url)
    } catch (err: any) {
      addToast({ title: 'Download Failed', message: err.message, type: 'danger' })
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs uppercase tracking-widest text-cyan-electric">
              Authorized Laboratory
            </span>
            <span className="text-text-muted">/</span>
            <span className="text-xs text-text-secondary">Virtual IoT Network Environment</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-text-primary font-display flex items-center gap-3">
            <FlaskConical className="w-6 h-6 text-violet-intelligence" />
            Virtual IoT Lab &amp; Controlled Security Terminal
          </h1>
          <p className="text-sm text-text-secondary mt-1">
            Isolated loopback simulator processes and allowlisted cyberattack scenarios feeding KRONOS real-time detection
          </p>
        </div>

        <div className="flex items-center gap-2 font-mono text-xs">
          <Badge variant="info" className="uppercase">
            Role: {user?.role || 'analyst'}
          </Badge>
          <Badge variant={devicesRunning ? 'success' : 'neutral'}>
            {devicesRunning ? 'Simulator Online' : 'Simulator Offline'}
          </Badge>
        </div>
      </div>

      <PageIntroBanner
        title="Loopback-Only Demonstration Environment"
        dataKind="simulated"
        safetyNote="127.0.0.1 loopback only · Never scans external networks"
        description={
          <>
            Hidden from routine navigation so normal users see a clean dashboard. Launch virtual IoT endpoints,
            trigger an allowlisted attack burst, and watch <GlossaryTerm termKey="xgboost" label="XGBoost" /> +{' '}
            <GlossaryTerm termKey="shap" label="TreeSHAP" /> detect and explain it live.
          </>
        }
        nextAction="1) Start Virtual IoT, 2) Start Monitoring in the quick bar or Live Monitoring, then 3) Select a scenario and click Start Test."
      />

      {isSessionError && (
        <Card className="p-4 border-crimson-threat/40 bg-crimson-threat/10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs text-crimson-threat">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{(sessionError as Error)?.message || 'Unable to load laboratory session.'}</span>
          </div>
          <Button size="sm" variant="secondary" onClick={() => refetchSession()}>
            Retry
          </Button>
        </Card>
      )}

      {/* Dual Terminals Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* 1. Virtual IoT Device Terminal */}
        <Card className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-3">
            <div>
              <h2 className="text-sm font-semibold text-text-primary flex items-center gap-2">
                <Terminal className="w-4 h-4 text-cyan-electric" />
                Virtual IoT Device Terminal
              </h2>
              <p className="text-xs text-text-muted mt-0.5">
                Manages real loopback IoT endpoints distinguished by device ID and port
              </p>
            </div>
            <Badge variant={devicesRunning ? 'success' : 'neutral'} className="font-mono text-[10px] uppercase">
              {session?.device_process?.status || 'stopped'}
              {session?.device_process?.pid ? ` · PID ${session.device_process.pid}` : ''}
            </Badge>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="primary"
              onClick={() => startDevicesMutation.mutate()}
              disabled={devicesRunning || startDevicesMutation.isPending}
              isLoading={startDevicesMutation.isPending}
              className="gap-1.5"
            >
              <Play className="w-3.5 h-3.5" />
              Start Virtual IoT
            </Button>
            <Button
              size="sm"
              variant="danger"
              onClick={() => stopDevicesMutation.mutate()}
              disabled={!devicesRunning || stopDevicesMutation.isPending}
              isLoading={stopDevicesMutation.isPending}
              className="gap-1.5"
            >
              <Square className="w-3.5 h-3.5" />
              Stop Virtual IoT
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => restartDevicesMutation.mutate()}
              disabled={restartDevicesMutation.isPending}
              className="gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restart
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => handleClearLogs('device')}
              className="gap-1.5 ml-auto"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => handleDownloadLogs('device')}
              className="gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              Download Logs
            </Button>
          </div>

          <XTermPanel channel="device" clearNonce={deviceClearNonce} isRunning={devicesRunning} />

          {/* Bound Simulator Endpoints */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-mono uppercase text-text-muted">
              Active Loopback Endpoints ({session?.endpoints?.length ?? 0})
            </div>
            {(session?.endpoints?.length ?? 0) === 0 ? (
              <div className="text-xs font-mono text-text-muted p-2.5 rounded bg-canvas-secondary border border-border-subtle">
                No simulator sockets bound. Click Start Virtual IoT to launch loopback endpoints.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {session!.endpoints.map((ep) => (
                  <div
                    key={ep.device_id}
                    className="p-2.5 rounded-lg bg-canvas-secondary border border-border-subtle font-mono text-[11px]"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-text-primary">{ep.device_id}</span>
                      <span className="text-emerald-signal text-[10px]">LISTENING</span>
                    </div>
                    <div className="text-cyan-electric truncate mt-0.5">{ep.bind_address}</div>
                    <div className="text-text-muted text-[10px] truncate">{ep.label}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>

        {/* 2. Security Test Terminal */}
        <Card className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-3">
            <div>
              <h2 className="text-sm font-semibold text-text-primary flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-crimson-threat" />
                Security Test Terminal
              </h2>
              <p className="text-xs text-text-muted mt-0.5">
                Allowlisted, loopback-bounded scenarios verified through two-stage ML + TreeSHAP
              </p>
            </div>
            <Badge
              variant={testRunning ? 'warning' : 'neutral'}
              className="font-mono text-[10px] uppercase"
            >
              {session?.test_process?.status || 'idle'}
              {session?.test_process?.pid ? ` · PID ${session.test_process.pid}` : ''}
            </Badge>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
            <div className="sm:col-span-8">
              <label className="block text-[10px] font-mono uppercase text-text-muted mb-1">
                Security Test Scenario
              </label>
              <select
                value={selectedScenario}
                onChange={(e) => setSelectedScenario(e.target.value)}
                disabled={testRunning}
                aria-label="Select Security Test Scenario"
                className="w-full bg-canvas-secondary border border-border-subtle rounded-lg text-xs px-3 py-2 text-text-primary focus:outline-none focus:border-cyan-electric font-mono"
              >
                {SCENARIO_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-4">
              <label className="block text-[10px] font-mono uppercase text-text-muted mb-1">
                Bursts (1–30)
              </label>
              <input
                type="number"
                min={1}
                max={30}
                value={burstCount}
                onChange={(e) => setBurstCount(Math.max(1, Math.min(30, Number(e.target.value) || 1)))}
                disabled={testRunning}
                aria-label="Test Burst Count"
                className="w-full bg-canvas-secondary border border-border-subtle rounded-lg text-xs px-3 py-2 text-text-primary font-mono focus:outline-none focus:border-cyan-electric"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="primary"
              onClick={() => startTestMutation.mutate()}
              disabled={testRunning || startTestMutation.isPending}
              isLoading={startTestMutation.isPending}
              className="gap-1.5"
            >
              <Play className="w-3.5 h-3.5" />
              Start Test
            </Button>
            <Button
              size="sm"
              variant="danger"
              onClick={() => stopTestMutation.mutate()}
              disabled={!testRunning || stopTestMutation.isPending}
              isLoading={stopTestMutation.isPending}
              className="gap-1.5"
            >
              <Square className="w-3.5 h-3.5" />
              Stop Test
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => handleClearLogs('test')}
              className="gap-1.5 ml-auto"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => handleDownloadLogs('test')}
              className="gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              Download Test Logs
            </Button>
          </div>

          <XTermPanel channel="test" clearNonce={testClearNonce} isRunning={testRunning} />

          <p className="text-[11px] text-text-muted font-mono">
            {SCENARIO_OPTIONS.find((s) => s.id === selectedScenario)?.description}
          </p>
        </Card>
      </div>

      {/* Monitoring, Session Info & Live Detection Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* 3. Monitoring & Connection Controls */}
        <Card className="p-5 space-y-4">
          <h2 className="text-sm font-semibold text-text-primary flex items-center gap-2 border-b border-border-subtle pb-2.5">
            <Radio className="w-4 h-4 text-cyan-electric" />
            Monitoring &amp; Connections
          </h2>

          <div className="space-y-2.5 text-xs font-mono">
            <div className="flex justify-between">
              <span className="text-text-muted">Loopback Wire Capture:</span>
              <span className={monitoringActive ? 'text-emerald-signal font-semibold' : 'text-text-secondary'}>
                {monitoringActive ? `Active (${monitoringStatus?.current_target_ip})` : 'Standby'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-text-muted">Simulator TX / RX:</span>
              <span className="text-text-primary">
                {session?.counters?.tx_bytes ?? 0}B / {session?.counters?.rx_bytes ?? 0}B
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-text-muted">Heartbeats Completed:</span>
              <span className="text-cyan-electric font-bold">{session?.counters?.heartbeats ?? 0}</span>
            </div>
          </div>

          <div className="flex flex-col gap-2 pt-2">
            <Button
              size="sm"
              variant={monitoringActive ? 'danger' : 'secondary'}
              onClick={() => toggleMonitoringMutation.mutate()}
              isLoading={toggleMonitoringMutation.isPending}
              className="justify-center gap-1.5"
            >
              {monitoringActive ? <Square className="w-3.5 h-3.5" /> : <Radio className="w-3.5 h-3.5" />}
              {monitoringActive ? 'Stop Loopback Monitoring' : 'Start Loopback Monitoring (127.0.0.1)'}
            </Button>

            <div className="grid grid-cols-2 gap-2">
              <Link
                to="/app/monitoring"
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md border border-border-subtle bg-canvas-secondary hover:border-cyan-electric text-xs font-mono text-text-secondary hover:text-text-primary"
              >
                <Activity className="w-3.5 h-3.5 text-cyan-electric" />
                Live Monitor
              </Link>
              <Link
                to="/app/devices"
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md border border-border-subtle bg-canvas-secondary hover:border-cyan-electric text-xs font-mono text-text-secondary hover:text-text-primary"
              >
                <Link2 className="w-3.5 h-3.5 text-violet-intelligence" />
                Remote Nodes
              </Link>
            </div>
          </div>
        </Card>

        {/* 4. Laboratory Session Info */}
        <Card className="p-5 space-y-4">
          <h2 className="text-sm font-semibold text-text-primary flex items-center gap-2 border-b border-border-subtle pb-2.5">
            <ShieldCheck className="w-4 h-4 text-emerald-signal" />
            Laboratory Session Info
          </h2>

          <div className="space-y-2.5 text-xs font-mono">
            <div className="flex justify-between gap-2">
              <span className="text-text-muted">Session ID:</span>
              <span className="text-text-primary truncate max-w-[180px]" title={session?.session_id}>
                {session?.session_id?.slice(0, 12) || 'N/A'}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-text-muted">Device Process:</span>
              <span className="text-text-primary">
                {session?.device_process?.status || 'stopped'} (lines: {session?.device_process?.line_count ?? 0})
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-text-muted">Started At:</span>
              <span className="text-text-secondary">
                {session?.device_process?.started_at
                  ? new Date(session.device_process.started_at).toLocaleTimeString()
                  : 'Not started'}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-text-muted">Last Test Scenario:</span>
              <span className="text-cyan-electric">{session?.test_process?.scenario || 'None'}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-text-muted">Security Scope:</span>
              <span className="text-emerald-signal">Loopback Only (127.0.0.1)</span>
            </div>
          </div>
        </Card>

        {/* 5. Live Detection Output */}
        <Card className="p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-border-subtle pb-2.5">
            <h2 className="text-sm font-semibold text-text-primary flex items-center gap-2">
              <Activity className="w-4 h-4 text-violet-intelligence" />
              Live Detection Output
            </h2>
            <span className="text-[11px] font-mono text-text-muted">
              {(session?.live_detections?.length ?? 0)} runs
            </span>
          </div>

          <div className="space-y-2 max-h-[210px] overflow-y-auto pr-1">
            {(session?.live_detections?.length ?? 0) === 0 ? (
              <div className="py-8 text-center text-xs font-mono text-text-muted">
                Run any Security Test scenario to view real-time Stage 1 / Stage 2 classifications.
              </div>
            ) : (
              session!.live_detections.map((det, idx) => (
                <div
                  key={`${det.timestamp || idx}-${idx}`}
                  onClick={() => det.incident_id && navigate(`/app/incidents/${det.incident_id}`)}
                  className="p-2.5 rounded-lg bg-canvas-secondary border border-border-subtle hover:border-cyan-electric/50 transition-colors cursor-pointer text-xs font-mono"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-text-primary truncate">{det.prediction}</span>
                    <Badge variant={getSeverityVariant(det.risk_label || 'Low')} className="text-[10px]">
                      {det.risk_label || 'Low'}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-text-muted mt-1">
                    <span>
                      Conf: {formatPercent(det.confidence ?? 0)} · {det.scenario || 'lab'}
                    </span>
                    {det.incident_id && <span className="text-cyan-electric">#{det.incident_id}</span>}
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>

      {/* 6. Recent Laboratory Incidents */}
      <Card className="p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-border-subtle pb-3">
          <h2 className="text-sm font-semibold text-text-primary flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-crimson-threat" />
            Recent Laboratory Incidents ({labIncidents.length})
          </h2>
          <Button size="sm" variant="ghost" onClick={() => refetchLabIncidents()}>
            Refresh
          </Button>
        </div>

        {labIncidents.length === 0 ? (
          <div className="py-8 text-center text-xs font-mono text-text-muted">
            No Virtual IoT Lab incidents persisted yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead className="bg-canvas-secondary text-text-muted border-b border-border-subtle">
                <tr>
                  <th className="py-2 px-3">ID</th>
                  <th className="py-2 px-3">Timestamp</th>
                  <th className="py-2 px-3">Endpoint / Source</th>
                  <th className="py-2 px-3">Classification</th>
                  <th className="py-2 px-3">Risk</th>
                  <th className="py-2 px-3">Status</th>
                  <th className="py-2 px-3 text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle/70 font-sans">
                {labIncidents.map((inc) => (
                  <tr key={inc.id} className="hover:bg-canvas-elevated/60 transition-colors">
                    <td className="py-2.5 px-3 font-mono font-bold text-text-primary">#{inc.id}</td>
                    <td className="py-2.5 px-3 text-text-muted font-mono text-[11px]">
                      {inc.timestamp ? formatTimeAgo(inc.timestamp) : 'N/A'}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-cyan-electric">{inc.source_ip || '127.0.0.1'}</td>
                    <td className="py-2.5 px-3 font-semibold text-text-primary">{inc.attack_type}</td>
                    <td className="py-2.5 px-3">
                      <Badge variant={getSeverityVariant(inc.risk_label)} className="text-[10px]">
                        {inc.risk_label}
                      </Badge>
                    </td>
                    <td className="py-2.5 px-3 text-text-secondary font-mono text-[11px]">
                      {inc.status || 'Awaiting Review'}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => navigate(`/app/incidents/${inc.id}`)}
                        className="gap-1"
                      >
                        Investigate <ArrowRight className="w-3.5 h-3.5" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  )
}
export default VirtualLabPage
