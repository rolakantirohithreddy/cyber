import { apiClient } from './client'
import type { ModelInfo, SystemReadiness } from './types'

export interface ModelFeatureSchemaItem {
  index: number
  name: string
  category: string
  description: string
  training_mean: number | null
  training_std: number | null
}

export interface ExtendedModelInfo extends ModelInfo {
  features?: string[]
  feature_schema?: ModelFeatureSchemaItem[]
}

export interface ThreatKnowledgeEntry {
  attack_type: string
  category?: string
  mitre_technique?: string
  technique_name?: string
  description?: string
  typical_impact?: string
  recommended_mitigation?: string
  nist_reference?: string
  cisa_reference?: string
  source_url?: string
  kb_version?: string
  kb_updated_at?: string
}

export interface ThreatKnowledgeResponse {
  entries: ThreatKnowledgeEntry[]
  total: number
  categories: string[]
}

export interface SystemVitalsResponse {
  timestamp: string
  host: {
    hostname: string
    os: string
    python_version: string
    cpu_cores: number | null
    cpu_percent: number | null
    memory_used_mb: number | null
    memory_total_mb: number | null
    memory_percent: number | null
    disk_used_gb: number | null
    disk_total_gb: number | null
    disk_free_gb: number | null
    disk_percent: number | null
    uptime_seconds: number
  }
  capture_driver: {
    npcap_available?: boolean
    driver_available?: boolean
    available?: boolean
    primary_interface: string | null
    driver_notes?: string | null
  }
  monitoring: Record<string, any>
  ml_engine: {
    ready: boolean
    model_version: string
    features_count: number
    stage2_classes_count: number
    warmup_latency_ms: number | null
    error?: string | null
  }
  llm_provider: {
    provider: string
    model: string
    status: string
    api_key_configured?: boolean
    last_error?: string | null
  }
  database: {
    status: string
    counts: Record<string, number>
    avg_pipeline_latency_ms: number | null
  }
  viewer_role: string
}

export interface AuditLogItem {
  id: number
  timestamp: string | null
  actor_email: string | null
  actor_role: string | null
  action: string
  category: string
  target_type: string | null
  target_id: string | null
  details: Record<string, any> | null
  ip_address: string | null
}

export interface PersistentNotification {
  id: number
  title: string
  message: string
  severity: string
  category: string
  incident_id: number | null
  is_read: boolean
  created_at: string | null
}

export async function getSystemReadinessApi(): Promise<SystemReadiness> {
  const { data } = await apiClient.get<SystemReadiness>('/health/ready')
  return data
}

export async function getModelInfoApi(): Promise<ExtendedModelInfo> {
  const { data } = await apiClient.get<ExtendedModelInfo>('/system/model-info')
  return data
}

export async function getThreatKnowledgeApi(category?: string): Promise<ThreatKnowledgeResponse> {
  const { data } = await apiClient.get<ThreatKnowledgeResponse>('/system/knowledge', {
    params: category ? { category } : undefined,
  })
  return data
}

export async function getSystemVitalsApi(): Promise<SystemVitalsResponse> {
  const { data } = await apiClient.get<SystemVitalsResponse>('/system/vitals')
  return data
}

export async function getAuditLogsApi(params?: { category?: string; limit?: number }): Promise<AuditLogItem[]> {
  const { data } = await apiClient.get<AuditLogItem[]>('/system/logs', { params })
  return data
}

export async function getNotificationsApi(limit = 50): Promise<PersistentNotification[]> {
  const { data } = await apiClient.get<PersistentNotification[]>('/notifications', { params: { limit } })
  return data
}

export async function markNotificationReadApi(id: number): Promise<void> {
  await apiClient.patch(`/notifications/${id}/read`)
}

export async function markAllNotificationsReadApi(): Promise<void> {
  await apiClient.patch('/notifications/read-all')
}

export interface UserSettings {
  email_alerts_critical: boolean
  flow_window_seconds: number
  risk_threshold: string
}

export async function getUserSettingsApi(): Promise<UserSettings> {
  const { data } = await apiClient.get<UserSettings>('/user/settings')
  return data
}

export async function updateUserSettingsApi(payload: Partial<UserSettings>): Promise<UserSettings> {
  const { data } = await apiClient.post<UserSettings>('/user/settings', payload)
  return data
}

export interface GlobalSettings {
  host_mitigation_enabled: boolean
  lab_enabled: boolean
  default_cooldown_seconds: number
  max_pcap_size_mb: number
  environment_role: string
}

export interface LabAvailability {
  lab_enabled: boolean
  role: string
  authorized: boolean
}

export async function getGlobalSettingsApi(): Promise<GlobalSettings> {
  const { data } = await apiClient.get<GlobalSettings>('/system/settings')
  return data
}

export async function updateGlobalSettingsApi(payload: { lab_enabled: boolean }): Promise<GlobalSettings> {
  const { data } = await apiClient.patch<GlobalSettings>('/system/settings', payload)
  return data
}

export async function getLabAvailabilityApi(): Promise<LabAvailability> {
  const { data } = await apiClient.get<LabAvailability>('/system/lab-availability')
  return data
}
