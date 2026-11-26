import { apiClient } from './client'
import type {
  AgentExecutionTrace,
  IncidentDetail,
  IncidentNote,
  IncidentSummary,
  TestingPresetItem,
  TrafficAnalytics,
  TrafficTimelineResponse,
} from './types'

export async function listIncidentsApi(params?: {
  source?: string
  status?: string
  limit?: number
}): Promise<IncidentSummary[]> {
  const { data } = await apiClient.get<IncidentSummary[]>('/incidents', { params })
  return data
}

export async function getIncidentStatsApi(): Promise<Record<string, any>> {
  const { data } = await apiClient.get<Record<string, any>>('/incidents/stats')
  return data
}

export async function getIncidentApi(id: number): Promise<IncidentDetail> {
  const { data } = await apiClient.get<IncidentDetail>(`/incidents/${id}`)
  return data
}

export async function getIncidentTracesApi(id: number): Promise<AgentExecutionTrace[]> {
  const { data } = await apiClient.get<AgentExecutionTrace[]>(`/incidents/${id}/traces`)
  return data
}

export async function downloadIncidentPdfApi(id: number): Promise<Blob> {
  const response = await apiClient.get(`/incidents/${id}/report`, {
    responseType: 'blob',
  })
  return response.data
}

export async function downloadSessionSummaryPdfApi(): Promise<Blob> {
  const response = await apiClient.get('/reports/session-summary', {
    params: { format: 'pdf' },
    responseType: 'blob',
  })
  return response.data
}

export async function mitigateIncidentApi(
  id: number,
  payload: { approved_by: string; force_simulation?: boolean }
): Promise<{
  status: string
  incident_id: number
  source_ip: string
  firewall_rule_applied: boolean
  message: string
}> {
  const { data } = await apiClient.post(`/incidents/${id}/mitigate`, payload)
  return data
}

export async function rollbackMitigationApi(
  id: number
): Promise<{ status: string; incident_id: number; source_ip: string; message: string }> {
  const { data } = await apiClient.post(`/incidents/${id}/rollback`)
  return data
}

export async function updateIncidentStatusApi(
  id: number,
  payload: { status: string; note?: string }
): Promise<IncidentSummary & { incident_id: number }> {
  const { data } = await apiClient.patch<IncidentSummary & { incident_id: number }>(
    `/incidents/${id}/status`,
    payload
  )
  return data
}

export async function listIncidentNotesApi(id: number): Promise<IncidentNote[]> {
  const { data } = await apiClient.get<IncidentNote[]>(`/incidents/${id}/notes`)
  return data
}

export async function addIncidentNoteApi(id: number, note: string): Promise<IncidentNote> {
  const { data } = await apiClient.post<IncidentNote>(`/incidents/${id}/notes`, { note })
  return data
}

export async function getTrafficTimelineApi(minutes = 15): Promise<TrafficTimelineResponse> {
  const { data } = await apiClient.get<TrafficTimelineResponse>('/traffic/timeline', {
    params: { minutes },
  })
  return data
}

export async function getTrafficAnalyticsApi(): Promise<TrafficAnalytics> {
  const { data } = await apiClient.get<any>('/traffic/analytics')
  const sev = data?.severity_distribution || {}
  const vectors = Array.isArray(data?.top_attack_vectors) ? data.top_attack_vectors : []
  const lat = data?.pipeline_latencies_ms || {}

  return {
    total_traffic_samples: Number(data?.total_traffic_samples ?? data?.total_samples ?? 0),
    total_incidents: Number(data?.total_incidents ?? 0),
    mitigated_incidents: Number(data?.mitigated_incidents ?? 0),
    severity_distribution: {
      Low: Number(sev.Low ?? data?.low_incidents ?? 0),
      Medium: Number(sev.Medium ?? data?.medium_incidents ?? 0),
      High: Number(sev.High ?? data?.high_incidents ?? 0),
      Critical: Number(sev.Critical ?? data?.critical_incidents ?? 0),
    },
    status_distribution: data?.status_distribution || {},
    top_attack_vectors: vectors,
    traffic_rates: {
      average_packet_rate: Number(data?.traffic_rates?.average_packet_rate ?? 0),
      peak_packet_rate: Number(data?.traffic_rates?.peak_packet_rate ?? 0),
    },
    pipeline_latencies_ms: {
      average: Number(lat.average ?? data?.avg_pipeline_latency_ms ?? 0),
      minimum: Number(lat.minimum ?? 0),
      maximum: Number(lat.maximum ?? 0),
    },
    // Normalized flat aliases for dashboard charts & KPI cards
    total_samples: Number(data?.total_traffic_samples ?? data?.total_samples ?? 0),
    critical_incidents: Number(sev.Critical ?? data?.critical_incidents ?? 0),
    high_incidents: Number(sev.High ?? data?.high_incidents ?? 0),
    medium_incidents: Number(sev.Medium ?? data?.medium_incidents ?? 0),
    low_incidents: Number(sev.Low ?? data?.low_incidents ?? 0),
    top_attack_types: vectors.length > 0 ? vectors : data?.top_attack_types || [],
    avg_pipeline_latency_ms: Number(lat.average ?? data?.avg_pipeline_latency_ms ?? 0),
  }
}

export async function predictFlowApi(features: Record<string, number>): Promise<any> {
  const { data } = await apiClient.post('/predict', features)
  return data
}

export async function runTestPipelineApi(payload: {
  preset_name?: string
  features?: Record<string, number>
}): Promise<any> {
  const { data } = await apiClient.post('/testing/run', payload)
  return data
}

export async function getTestPresetsApi(): Promise<TestingPresetItem[]> {
  const { data } = await apiClient.get<TestingPresetItem[]>('/testing/presets')
  return Array.isArray(data) ? data : []
}
