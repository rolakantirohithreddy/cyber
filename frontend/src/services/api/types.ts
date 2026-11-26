/**
 * Master TypeScript schema contracts matching the KRONOS FastAPI backend models.
 */

// ── Auth & Users ─────────────────────────────────────────────────────────────
export interface User {
  id?: number
  email: string
  role: 'admin' | 'analyst' | 'viewer'
  is_verified: boolean
  created_at: string
  full_name?: string | null
}

export interface LoginResponse {
  access_token: string
  token_type: string
  role: 'admin' | 'analyst' | 'viewer'
  email: string
}

export interface RegisterRequest {
  email: string
  password: string
  confirm_password: string
  role?: 'admin' | 'analyst' | 'viewer'
}

// ── System Health & Readiness ────────────────────────────────────────────────
export interface SystemReadiness {
  status: 'ready' | 'degraded' | 'offline'
  timestamp: string
  version: string
  ml_engine: {
    ready: boolean
    model_version: string
    features_count: number
    stage2_classes_count: number
    warmup_latency_ms: number
    error?: string | null
  }
  capture_driver: {
    driver_available?: boolean
    npcap_available?: boolean
    primary_interface: string | null
    driver?: string
    driver_notes?: string | null
    available?: boolean
    interface_count?: number
    interfaces_count?: number
    interfaces?: Array<{ name: string; description?: string; friendly_name?: string }>
  }
  database: {
    connected: boolean
    engine: string
    error?: string | null
  }
  detection_pipeline: {
    queue_size: number
    queue_maxsize?: number
    total_processed: number
    attacks_detected: number
    benign_flows?: number
    agent_runs_completed?: number
    agent_runs_dropped?: number
    worker_alive: boolean
  }
  system_resources: {
    memory_percent_used: number
    disk_free_gb: number
    memory_total_mb?: number
    memory_available_mb?: number
    cpu_count?: number
  }
  llm_provider?: {
    provider: string
    configured_provider?: string
    model: string
    status: string
    api_key_configured?: boolean
    supports_streaming?: boolean
    last_error?: string | null
  }
}

// ── Incidents & Detections ───────────────────────────────────────────────────
export interface FeatureContribution {
  feature: string
  value: number
  contribution?: number
  shap_value?: number
  direction?: string
  baseline_mean?: number | null
  baseline_std?: number | null
  deviation_sigmas?: number | null
  training_mean?: number | null
  training_std?: number | null
  z_score?: number | null
}

export interface IncidentSummary {
  id: number
  request_id: string
  timestamp: string
  source_ip: string
  destination_ip?: string | null
  protocol?: string | null
  attack_type: string
  risk_label: string
  risk_score: number
  confidence: number
  mitigated: boolean
  status?: string
  run_id?: string | null
  input_source?: string
  source?: string
}

export interface IncidentDetail extends IncidentSummary {
  stage1_probability: number
  stage2_probability: number
  uncertainty_score?: number
  feature_quality_status?: string
  top_features: FeatureContribution[]
  shap_base_value?: number
  inference_latency_ms?: number
  shap_latency_ms?: number
  pipeline_latency_ms?: number
  context?: {
    attack_name: string
    mitre_attack_id: string
    mitre_technique_name: string
    description: string
    nist_guidelines: string
    cisa_advisories: string
    recommended_mitigation: string
    severity: string
  } | null
  mitigation_plan?: {
    action: string
    target: string
    firewall_command: string
    reversibility: string
    requires_human_approval: boolean
    estimated_impact: string
  } | null
  validation?: {
    approved: boolean
    safety_checks_passed: boolean
    notes: string
  } | null
  executive_summary?: string | null
  notes?: IncidentNote[]
  mitigation_actions?: Array<{
    id?: number
    action_type?: string
    target?: string | null
    status?: string
    command?: string | null
    executed_by?: string | null
    timestamp?: string | null
    notes?: string | null
  }>
}

export interface IncidentNote {
  id: number
  incident_id: number
  author_email: string
  note: string
  created_at: string | null
}

export interface AgentExecutionTrace {
  id: number
  run_id: string
  incident_id?: number | null
  agent_name: string
  status: 'success' | 'completed' | 'failed' | 'fallback' | 'skipped' | 'running'
  latency_ms: number
  input_summary?: string | null
  output_summary?: string | null
  error_message?: string | null
  created_at: string
  timestamp?: string | null
}

// ── Traffic Telemetry & Timeline ─────────────────────────────────────────────
export interface TrafficSample {
  id: number
  timestamp: string
  source_ip: string
  packet_rate: number
  risk_score: number
  prediction: string
}

export interface TrafficTimelineResponse {
  window_minutes: number
  sample_count: number
  incident_count: number
  samples: TrafficSample[]
  incidents: {
    id: number
    request_id: string
    timestamp: string | null
    source_ip: string
    attack_type: string
    risk_label: string
    risk_score: number
    confidence: number
    mitigated: boolean
  }[]
}

export interface TrafficAnalytics {
  total_traffic_samples: number
  total_incidents: number
  mitigated_incidents: number
  severity_distribution: {
    Low: number
    Medium: number
    High: number
    Critical: number
  }
  status_distribution: Record<string, number>
  top_attack_vectors: { attack_type: string; count: number }[]
  traffic_rates: {
    average_packet_rate: number
    peak_packet_rate: number
  }
  pipeline_latencies_ms: {
    average: number
    minimum: number
    maximum: number
  }
  // Normalized helper getters populated by API layer
  total_samples: number
  critical_incidents: number
  high_incidents: number
  medium_incidents: number
  low_incidents: number
  top_attack_types: { attack_type: string; count: number }[]
  avg_pipeline_latency_ms: number
}

export interface TestingPresetItem {
  name: string
  description: string
  features: Record<string, number>
}

// ── Devices & Network ────────────────────────────────────────────────────────
export interface DiscoveredDevice {
  ip: string
  mac: string
  vendor: string
  device_type: string
  confidence?: number
  matched_signals?: string[]
  hostname?: string | null
  is_gateway?: boolean
  is_pinned?: boolean
  nickname?: string | null
  last_seen_ip?: string | null
  pinned_at?: string | null
  ip_address?: string
  mac_address?: string
  status?: string
  notes?: string
  last_seen?: string
}

export interface PinDeviceRequest {
  ip: string
  mac: string
  device_type: string
  nickname?: string | null
  ip_address?: string
  mac_address?: string
  hostname?: string
  notes?: string
}

// ── Live Monitoring ──────────────────────────────────────────────────────────
export interface MonitoringStatus {
  monitoring_active?: boolean
  current_target_ip?: string | null
  mode?: 'local' | 'arp_redirect' | 'external' | null
  capture_loop_alive?: boolean
  last_cycle_at?: string | null
  packets_seen_last_window?: number
  arp_redirect_active?: boolean
  host_ip?: string
  local_ips?: string[]
  active?: boolean
  is_capturing?: boolean
  target_ip?: string | null
  packets_captured?: number
  bytes_captured?: number
  attacks_detected?: number
  active_flows_count?: number
  selected_interface?: string | null
  latest_flow_metrics?: {
    rate_pps?: number
    iat_seconds?: number
    avg_packet_bytes?: number
    syn_flag_indicator?: number
    prediction?: string
    confidence?: number
    source_ip?: string
    source_mode?: string
  } | null
}

export interface NetworkInterface {
  name: string
  description?: string
  ip?: string
  friendly_name?: string
  ip_address?: string
  is_up?: boolean
}

export interface MonitoringLogEntry {
  timestamp: string
  level: 'INFO' | 'WARNING' | 'ERROR' | 'CRITICAL'
  message: string
  source_ip?: string
}

// ── Virtual Laboratory & Simulation ──────────────────────────────────────────
export interface VirtualDevice {
  id: string
  name: string
  device_type: 'camera' | 'temperature_sensor' | 'smart_plug'
  ip: string
  mac: string
  status: 'online' | 'offline' | 'under_attack'
  current_state: Record<string, any>
}

export interface ReplayMetrics {
  status: 'idle' | 'running' | 'paused' | 'completed' | 'stopped'
  total_samples: number
  processed_samples: number
  detected_attacks: number
  detected_benign: number
  accuracy_percent: number
  progress_percent: number
  speed_multiplier: number
  confusion_matrix: {
    true_positive: number
    false_positive: number
    true_negative: number
    false_negative: number
  }
  per_class_accuracy?: Record<string, { total: number; correct: number; percent: number }>
}

export interface PcapAnalysisResult {
  total_packets?: number
  packet_count?: number
  total_flows?: number
  flows_extracted?: number
  attacks_detected: number
  benign_flows?: number
  duration_seconds?: number
  analysis_time_ms?: number
  incidents: IncidentSummary[]
  filename?: string
  file_size_bytes?: number
  packets_analyzed?: number
  incidents_created?: {
    incident_id: number
    attack_type: string
    risk_label: string
    risk_score: number
  }[]
  error?: string | null
}

// ── AI SOC Assistant ─────────────────────────────────────────────────────────
export interface ChatMessage {
  id: string
  sender: 'user' | 'assistant'
  content: string
  timestamp: string
  provider?: 'offline_fallback' | 'gemini'
  sources?: string[]
}

export interface ConversationSession {
  id: string
  title: string
  created_at: string
  updated_at: string
  message_count: number
}

// ── Model Intelligence ───────────────────────────────────────────────────────
export interface ModelInfo {
  model_version: string
  model_timestamp: string
  n_features: number
  stage1_hyperparams: Record<string, any>
  stage2_hyperparams: Record<string, any>
  attack_classes: string[]
  n_attack_classes: number
  dataset: string
  architecture: string
  shap_supported?: boolean
  pipeline_version?: string
}

// ── System & User Settings ───────────────────────────────────────────────────
export interface UserSettings {
  email_alerts_critical: boolean
  flow_window_seconds: number
  risk_threshold: string
}

export interface GlobalSettings {
  host_mitigation_enabled: boolean
  lab_enabled?: boolean
  default_cooldown_seconds: number
  max_pcap_size_mb: number
  environment_role: string
}
