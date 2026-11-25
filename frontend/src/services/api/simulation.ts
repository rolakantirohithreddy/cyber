import { apiClient } from './client'
import type { PcapAnalysisResult, ReplayMetrics, VirtualDevice } from './types'

// ── Mode A: Virtual IoT Laboratory ───────────────────────────────────────────
export async function listVirtualDevicesApi(): Promise<VirtualDevice[]> {
  const { data } = await apiClient.get<VirtualDevice[]>('/simulation/lab/devices')
  return data
}

export async function startVirtualLabApi(): Promise<{ status: string; message: string }> {
  const { data } = await apiClient.post('/simulation/lab/start')
  return data
}

export async function stopVirtualLabApi(): Promise<{ status: string; message: string }> {
  const { data } = await apiClient.post('/simulation/lab/stop')
  return data
}

export async function injectAttackApi(target_device_id: string, attack_type: string): Promise<any> {
  const { data } = await apiClient.post('/simulation/lab/attack', {
    target_device_id,
    attack_type,
  })
  return data
}

export function getVirtualCameraShotUrl(): string {
  const base = import.meta.env.VITE_API_BASE_URL || '/api'
  return `${base}/simulation/lab/camera/shot.jpg?t=${Date.now()}`
}

export async function toggleSmartPlugApi(state: 'ON' | 'OFF'): Promise<{ state: string; power_watts: number }> {
  const { data } = await apiClient.post('/simulation/lab/plug/state', { state })
  return data
}

export async function getSensorTelemetryApi(): Promise<{ temperature_c: number; humidity_pct: number; timestamp: string }> {
  const { data } = await apiClient.get('/simulation/lab/sensor/telemetry')
  return data
}

// ── Mode A+: Terminal-First Virtual IoT Lab Controls ─────────────────────────
export interface LabProcessInfo {
  status: 'stopped' | 'running' | 'completed' | 'error'
  pid: number | null
  started_at: string | null
  stopped_at: string | null
  exit_code: number | null
  scenario: string | null
  line_count: number
}

export interface LabEndpointInfo {
  device_id: string
  label: string
  bind_address: string
  endpoint: string
  status: string
}

export interface LabDetectionItem {
  incident_id?: number | null
  prediction: string
  stage1_probability?: number
  stage2_probability?: number
  confidence?: number
  risk_label?: string
  risk_score?: number
  scenario?: string
  source_ip?: string
  timestamp?: string
}

export interface LabSessionState {
  session_id: string
  device_process: LabProcessInfo
  test_process: LabProcessInfo
  endpoints: LabEndpointInfo[]
  counters: { heartbeats?: number; tx_bytes?: number; rx_bytes?: number }
  live_detections: LabDetectionItem[]
  allowed_scenarios: string[]
}

export async function getLabSessionApi(): Promise<LabSessionState> {
  const { data } = await apiClient.get<LabSessionState>('/simulation/lab/session')
  return data
}

export async function startLabProcessesApi(): Promise<LabSessionState> {
  const { data } = await apiClient.post<LabSessionState>('/simulation/lab/processes/start')
  return data
}

export async function stopLabProcessesApi(): Promise<LabSessionState> {
  const { data } = await apiClient.post<LabSessionState>('/simulation/lab/processes/stop')
  return data
}

export async function restartLabProcessesApi(): Promise<LabSessionState> {
  const { data } = await apiClient.post<LabSessionState>('/simulation/lab/processes/restart')
  return data
}

export async function startLabTestApi(payload: {
  scenario: string
  count?: number
  target_port?: number | null
}): Promise<LabSessionState> {
  const { data } = await apiClient.post<LabSessionState>('/simulation/lab/tests/start', payload)
  return data
}

export async function stopLabTestApi(): Promise<LabSessionState> {
  const { data } = await apiClient.post<LabSessionState>('/simulation/lab/tests/stop')
  return data
}

export async function getLabLogsApi(channel: 'device' | 'test'): Promise<{ channel: string; lines: string[] }> {
  const { data } = await apiClient.get<{ channel: string; lines: string[] }>('/simulation/lab/logs', {
    params: { channel },
  })
  return data
}

export async function clearLabLogsApi(channel: 'device' | 'test'): Promise<void> {
  await apiClient.post('/simulation/lab/logs/clear', null, { params: { channel } })
}

export async function downloadLabLogsApi(channel: 'device' | 'test'): Promise<Blob> {
  const { data } = await apiClient.get('/simulation/lab/logs/download', {
    params: { channel },
    responseType: 'blob',
  })
  return data
}

// ── Mode B: Evaluation Dataset Replay ─────────────────────────────────────────
export async function startDatasetReplayApi(speed_multiplier = 5.0): Promise<{ status: string; speed: number }> {
  const { data } = await apiClient.post('/simulation/replay/start', { speed_multiplier })
  return data
}

export async function getDatasetReplayStatusApi(): Promise<ReplayMetrics> {
  const { data } = await apiClient.get<ReplayMetrics>('/simulation/replay/status')
  return data
}

export async function controlDatasetReplayApi(action: 'pause' | 'resume' | 'stop' | 'reset'): Promise<any> {
  const { data } = await apiClient.post(`/simulation/replay/${action}`)
  return data
}

// ── Mode C: Offline PCAP Analyzer ────────────────────────────────────────────
export async function uploadPcapFileApi(
  file: File,
  onUploadProgress?: (progressEvent: { loaded: number; total?: number }) => void
): Promise<PcapAnalysisResult> {
  const formData = new FormData()
  formData.append('file', file)

  const { data } = await apiClient.post<PcapAnalysisResult>('/simulation/pcap/upload', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
    timeout: 120000, // 2 minutes for larger PCAPs
    onUploadProgress,
  })
  return data
}
