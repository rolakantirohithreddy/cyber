/** Frontend view models. Convert verified server payloads into these types in the adapter. */
export type Severity = 'Critical' | 'High' | 'Medium' | 'Low'
export type IncidentStatus = 'Open' | 'Investigating' | 'Resolved'
export type DeviceStatus = 'Online' | 'Offline'
export type ObservationSource =
  | 'Virtual device'
  | 'Dataset replay'
  | 'Offline capture'
  | 'Live monitoring'
export type DeviceType =
  | 'Gateway'
  | 'Camera'
  | 'Sensor'
  | 'Controller'
  | 'Hub'
  | 'Meter'
export type RunState = 'Complete' | 'Pending' | 'Running' | 'Failed' | 'Skipped'
export type ResponseStatus =
  | 'Awaiting approval'
  | 'Approved'
  | 'Rejected'
  | 'Applied'
  | 'Rolled back'
export type ShapState =
  | 'Available'
  | 'Pending'
  | 'Unavailable'
  | 'Failed'
  | 'Not applicable'

export interface Device {
  id: string
  name: string
  type: DeviceType
  ip: string | null
  status: DeviceStatus
  lastSeen: string
  source: ObservationSource
  location: string
  x: number
  y: number
}

export interface Link {
  source: string
  target: string
  basis: 'Configured' | 'Observed'
}

export interface ShapContribution {
  feature: string
  /** Signed contribution in the model's documented output space. */
  value: number
  explanation: string
}

export interface TimelineEvent {
  time: string
  title: string
  detail: string
}

export interface Note {
  id: string
  text: string
  author: string
  time: string
}

export interface Agent {
  id: string
  name: string
  role: string
  dependsOn: string[]
}

export interface AgentRun {
  agentId: string
  status: RunState
  durationMs: number | null
  finding: string
  evidence: string[]
  error: string | null
}

export interface Incident {
  id: string
  title: string
  deviceId: string
  time: string
  severity: Severity
  status: IncidentStatus
  source: ObservationSource
  summary: string
  /** Multiclass probability (0..1). Never reuse as the binary detector's probability. */
  confidence: number | null
  /** Triage points on this view model's documented 0..100 scale. */
  risk: number | null
  stage1: string
  stage2: string
  uncertainty: string
  timeline: TimelineEvent[]
  shap: ShapContribution[]
  shapState: ShapState
  shapOutput: string | null
  agentRuns: AgentRun[]
  knowledgeIds: string[]
  notes: Note[]
}

export interface Recommendation {
  id: string
  incidentId: string
  category:
    | 'Immediate containment'
    | 'Investigation'
    | 'Recovery'
    | 'Prevention'
  title: string
  reason: string
  evidence: string[]
  status: ResponseStatus
  scope: 'Laboratory' | 'Physical network'
  requiresApproval: boolean
  notes: Note[]
}

export interface KnowledgeEntry {
  id: string
  title: string
  category: string
  description: string
  defense: string
  source: string
  url: string
}

export interface TrafficBucket {
  /** UTC start of a completed one-hour observation window. */
  time: string
  benign: number
  threats: number
}

export interface Flow {
  id: string
  time: string
  deviceId: string
  src: string
  dst: string
  protocol: string
  packets: number
  bytes: number
  source: ObservationSource
  incidentId: string | null
}

export interface LogEntry {
  id: string
  time: string
  kind: 'Activity' | 'Response' | 'Audit'
  actor: string
  message: string
  incidentId: string | null
}

export interface Notice {
  id: string
  time: string
  title: string
  detail: string
  incidentId: string | null
  read: boolean
}

export interface Report {
  id: string
  incidentId: string
  title: string
  time: string
}

export interface ModelInfo {
  id: string
  name: string
  stage: string
  purpose: string
  version: string | null
  readiness: string
  features: number
  dataset: string
  evaluation: string | null
  inferenceMs: number | null
  limitation: string
}

export interface Vitals {
  cpu: number | null
  ram: number | null
  backend: string
  database: string
  model: string
  monitoring: string
  provider: string
}

export interface NetworkInterface {
  id: string
  name: string
  source: ObservationSource
  available: boolean
}

export interface WorkspaceData {
  asOf: string
  devices: Device[]
  links: Link[]
  incidents: Incident[]
  agents: Agent[]
  recommendations: Recommendation[]
  knowledge: KnowledgeEntry[]
  traffic: TrafficBucket[]
  flows: Flow[]
  logs: LogEntry[]
  notices: Notice[]
  reports: Report[]
  models: ModelInfo[]
  vitals: Vitals
  interfaces: NetworkInterface[]
}
