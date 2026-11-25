import { apiClient } from './client'
import type {
  AgentExecutionTrace,
  IncidentDetail,
  IncidentNote,
  IncidentSummary,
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
): Promise<{ status: string; incident_id: number; source_ip: string; firewall_rule_applied: boolean; message: string }> {
  const { data } = await apiClient.post(`/incidents/${id}/mitigate`, payload)
  return data
}

export async function rollbackMitigationApi(id: number): Promise<{ status: string; incident_id: number; source_ip: string; message: string }> {
  const { data } = await apiClient.post(`/incidents/${id}/rollback`)
  return data
}

export async function updateIncidentStatusApi(
  id: number,
  payload: { status: string; note?: string }
): Promise<{ status: string; incident_id: number; record: IncidentSummary }> {
  const { data } = await apiClient.patch(`/incidents/${id}/status`, payload)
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
  const { data } = await apiClient.get<TrafficAnalytics>('/traffic/analytics')
  return data
}

export async function predictFlowApi(features: Record<string, number>): Promise<any> {
  const { data } = await apiClient.post('/predict', features)
  return data
}

export async function runTestPipelineApi(payload: { preset_name?: string; features?: Record<string, number> }): Promise<any> {
  const { data } = await apiClient.post('/testing/run', payload)
  return data
}

export async function getTestPresetsApi(): Promise<Record<string, Record<string, number>>> {
  const { data } = await apiClient.get<Record<string, Record<string, number>>>('/testing/presets')
  return data
}
