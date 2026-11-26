/**
 * A fictional analyst workspace, frozen at noon UTC. Nothing here is read from
 * a machine, real capture, CICIoT2023 row, external AI service or trained model.
 */
import type {
  Agent,
  AgentRun,
  Device,
  Flow,
  Incident,
  IncidentStatus,
  KnowledgeEntry,
  Link,
  LogEntry,
  ModelInfo,
  ObservationSource,
  Recommendation,
  Report,
  Severity,
  ShapContribution,
  TrafficBucket,
  WorkspaceData,
} from './types'

const asOf = '2026-11-25T12:00:00.000Z'
const stamp = (date: string, clock: string) =>
  `2026-11-${date}T${clock}:00.000Z`
function shift(time: string, seconds: number): string {
  return new Date(Date.parse(time) + seconds * 1000).toISOString()
}

const devices: Device[] = [
  {
    id: 'GW-01',
    name: 'Prism Gateway',
    type: 'Gateway',
    ip: '192.0.2.1',
    status: 'Online',
    lastSeen: asOf,
    source: 'Virtual device',
    location: 'Operations room',
    x: 0.48,
    y: 0.49,
  },
  {
    id: 'SW-02',
    name: 'Studio Hub',
    type: 'Hub',
    ip: '192.0.2.2',
    status: 'Online',
    lastSeen: asOf,
    source: 'Virtual device',
    location: 'East studio',
    x: 0.22,
    y: 0.44,
  },
  {
    id: 'SW-03',
    name: 'Lab Hub',
    type: 'Hub',
    ip: '192.0.2.3',
    status: 'Online',
    lastSeen: asOf,
    source: 'Virtual device',
    location: 'Research lab',
    x: 0.72,
    y: 0.49,
  },
  {
    id: 'CAM-04',
    name: 'Atrium Camera',
    type: 'Camera',
    ip: '192.0.2.14',
    status: 'Online',
    lastSeen: stamp('25', '11:59'),
    source: 'Virtual device',
    location: 'East studio',
    x: 0.1,
    y: 0.2,
  },
  {
    id: 'ENV-05',
    name: 'Climate Sensor',
    type: 'Sensor',
    ip: '192.0.2.15',
    status: 'Online',
    lastSeen: stamp('25', '11:58'),
    source: 'Virtual device',
    location: 'Research lab',
    x: 0.88,
    y: 0.25,
  },
  {
    id: 'PWR-06',
    name: 'Power Meter',
    type: 'Meter',
    ip: '192.0.2.16',
    status: 'Online',
    lastSeen: stamp('25', '11:58'),
    source: 'Virtual device',
    location: 'East studio',
    x: 0.12,
    y: 0.73,
  },
  {
    id: 'AIR-07',
    name: 'Air Controller',
    type: 'Controller',
    ip: '192.0.2.17',
    status: 'Online',
    lastSeen: stamp('25', '11:59'),
    source: 'Virtual device',
    location: 'Research lab',
    x: 0.88,
    y: 0.71,
  },
  {
    id: 'CAM-08',
    name: 'Loading Bay Camera',
    type: 'Camera',
    ip: '192.0.2.18',
    status: 'Online',
    lastSeen: stamp('25', '11:56'),
    source: 'Virtual device',
    location: 'Service entrance',
    x: 0.47,
    y: 0.17,
  },
  {
    id: 'ENV-09',
    name: 'Cold Room Sensor',
    type: 'Sensor',
    ip: '192.0.2.19',
    status: 'Offline',
    lastSeen: stamp('24', '16:12'),
    source: 'Offline capture',
    location: 'Cold storage',
    x: 0.49,
    y: 0.83,
  },
]
const links: Link[] = [
  ['GW-01', 'SW-02'],
  ['GW-01', 'SW-03'],
  ['GW-01', 'CAM-08'],
  ['GW-01', 'ENV-09'],
  ['SW-02', 'CAM-04'],
  ['SW-02', 'PWR-06'],
  ['SW-03', 'ENV-05'],
  ['SW-03', 'AIR-07'],
].map(([source, target]) => ({ source, target, basis: 'Configured' }))

const agents: Agent[] = [
  {
    id: 'evidence',
    name: 'Evidence',
    role: 'Collects observation details and checks which facts are available for review.',
    dependsOn: [],
  },
  {
    id: 'intel',
    name: 'Threat intelligence',
    role: 'Retrieves reference material that can help interpret a detection.',
    dependsOn: ['evidence'],
  },
  {
    id: 'risk',
    name: 'Risk assessment',
    role: 'Considers device context and potential impact to help prioritize an incident.',
    dependsOn: ['evidence'],
  },
  {
    id: 'response',
    name: 'Response planning',
    role: 'Proposes a scoped defensive action and explains the trade-offs.',
    dependsOn: ['intel', 'risk'],
  },
  {
    id: 'validation',
    name: 'Validation',
    role: 'Reviews the proposed scope, supporting evidence and approval requirement.',
    dependsOn: ['response'],
  },
  {
    id: 'report',
    name: 'Reporting',
    role: 'Summarizes the investigation and preserves links to its supporting evidence.',
    dependsOn: ['validation'],
  },
]

const knowledge: KnowledgeEntry[] = [
  {
    id: 'KB-1498',
    title: 'Network denial of service',
    category: 'Availability',
    description:
      'Traffic volume can consume shared network capacity and interrupt a device or service.',
    defense:
      'Check traffic against the device baseline and review service availability with the network owner.',
    source: 'MITRE ATT&CK · T1498',
    url: 'https://attack.mitre.org/techniques/T1498/',
  },
  {
    id: 'KB-1046',
    title: 'Network service discovery',
    category: 'Discovery',
    description:
      'A device may contact several services while looking for those it can reach.',
    defense:
      'Compare the observation with the approved inventory and scheduled discovery jobs.',
    source: 'MITRE ATT&CK · T1046',
    url: 'https://attack.mitre.org/techniques/T1046/',
  },
  {
    id: 'KB-1110',
    title: 'Brute force',
    category: 'Credential access',
    description:
      'Repeated attempts to authenticate may indicate someone is trying to guess a credential.',
    defense:
      'Correlate the network observation with authentication failures and the device owner’s maintenance schedule.',
    source: 'MITRE ATT&CK · T1110',
    url: 'https://attack.mitre.org/techniques/T1110/',
  },
]

interface ExamplePattern {
  title: string
  stage2: string
  knowledgeId: string
  summary: string
  uncertainty: string
  check: string
  shap: ShapContribution[]
}
const patterns: Record<'volume' | 'discovery' | 'login', ExamplePattern> = {
  volume: {
    title: 'Traffic flood',
    stage2: 'Flood-like traffic',
    knowledgeId: 'KB-1498',
    summary:
      'The example window contains a burst of short incoming flows concentrated on one device.',
    uncertainty:
      'A software rollout can also produce a burst. Check the maintenance schedule and service availability.',
    check: 'Compare the sample window with the device’s usual traffic volume.',
    shap: [
      {
        feature: 'Packet rate',
        value: 1.08,
        explanation:
          'The high packet rate pushes the example toward the flood-like class.',
      },
      {
        feature: 'Flow interval',
        value: 0.64,
        explanation: 'Closely spaced flows add support for this class.',
      },
      {
        feature: 'Mean packet size',
        value: -0.3,
        explanation: 'Packet size partly offsets the other contributions.',
      },
      {
        feature: 'Flow duration',
        value: 0.19,
        explanation: 'Short-lived flows add a smaller positive contribution.',
      },
    ],
  },
  discovery: {
    title: 'Service discovery',
    stage2: 'Discovery-like traffic',
    knowledgeId: 'KB-1046',
    summary:
      'The sample device contacted several services in short succession.',
    uncertainty:
      'An authorized inventory scan could look similar. Check the device owner’s approved work.',
    check: 'Check whether an inventory job was scheduled during this window.',
    shap: [
      {
        feature: 'Flow interval',
        value: 0.82,
        explanation: 'Rapid successive flows support the example class.',
      },
      {
        feature: 'Packet count',
        value: 0.43,
        explanation:
          'The number of packets contributes to the example decision.',
      },
      {
        feature: 'Flow duration',
        value: -0.26,
        explanation: 'The duration pulls the result away from this class.',
      },
    ],
  },
  login: {
    title: 'Repeated access attempts',
    stage2: 'Repeated-access pattern',
    knowledgeId: 'KB-1110',
    summary:
      'Several short sessions reached the management service within one sample observation window.',
    uncertainty:
      'Network traffic alone cannot establish whether a password was guessed. Check authentication logs.',
    check:
      'Compare the session timestamps with authentication events on the device.',
    shap: [
      {
        feature: 'Packet rate',
        value: 0.55,
        explanation: 'The repeated sessions increase the sample class score.',
      },
      {
        feature: 'Flow duration',
        value: 0.34,
        explanation: 'Short sessions contribute additional support.',
      },
      {
        feature: 'Payload size',
        value: -0.19,
        explanation: 'Payload size reduces the example score.',
      },
    ],
  },
}

interface IncidentSeed {
  id: string
  deviceId: string
  time: string
  pattern: keyof typeof patterns
  source: ObservationSource
  severity: Severity
  status: IncidentStatus
  confidence: number
  risk: number
  shapState?: Incident['shapState']
}
const seeds: IncidentSeed[] = [
  {
    id: 'INC-1042',
    deviceId: 'CAM-04',
    time: stamp('25', '11:42'),
    pattern: 'volume',
    source: 'Virtual device',
    severity: 'High',
    status: 'Open',
    confidence: 0.942,
    risk: 78,
  },
  {
    id: 'INC-1041',
    deviceId: 'AIR-07',
    time: stamp('25', '10:18'),
    pattern: 'discovery',
    source: 'Dataset replay',
    severity: 'Medium',
    status: 'Investigating',
    confidence: 0.836,
    risk: 55,
  },
  {
    id: 'INC-1040',
    deviceId: 'GW-01',
    time: stamp('25', '08:34'),
    pattern: 'login',
    source: 'Virtual device',
    severity: 'Critical',
    status: 'Investigating',
    confidence: 0.878,
    risk: 92,
  },
  {
    id: 'INC-1039',
    deviceId: 'PWR-06',
    time: stamp('25', '06:12'),
    pattern: 'discovery',
    source: 'Virtual device',
    severity: 'Low',
    status: 'Resolved',
    confidence: 0.674,
    risk: 22,
    shapState: 'Unavailable',
  },
  {
    id: 'INC-1038',
    deviceId: 'ENV-09',
    time: stamp('24', '16:12'),
    pattern: 'volume',
    source: 'Offline capture',
    severity: 'High',
    status: 'Investigating',
    confidence: 0.906,
    risk: 73,
  },
  {
    id: 'INC-1037',
    deviceId: 'CAM-08',
    time: stamp('24', '12:23'),
    pattern: 'login',
    source: 'Dataset replay',
    severity: 'Medium',
    status: 'Resolved',
    confidence: 0.753,
    risk: 51,
  },
  {
    id: 'INC-1036',
    deviceId: 'ENV-05',
    time: stamp('23', '14:19'),
    pattern: 'discovery',
    source: 'Dataset replay',
    severity: 'Low',
    status: 'Resolved',
    confidence: 0.723,
    risk: 29,
    shapState: 'Pending',
  },
  {
    id: 'INC-1035',
    deviceId: 'SW-03',
    time: stamp('22', '17:45'),
    pattern: 'volume',
    source: 'Virtual device',
    severity: 'High',
    status: 'Resolved',
    confidence: 0.881,
    risk: 74,
  },
  {
    id: 'INC-1034',
    deviceId: 'SW-02',
    time: stamp('20', '09:56'),
    pattern: 'discovery',
    source: 'Offline capture',
    severity: 'Medium',
    status: 'Resolved',
    confidence: 0.811,
    risk: 46,
    shapState: 'Failed',
  },
  {
    id: 'INC-1033',
    deviceId: 'CAM-04',
    time: stamp('16', '10:11'),
    pattern: 'login',
    source: 'Virtual device',
    severity: 'Low',
    status: 'Resolved',
    confidence: 0.718,
    risk: 25,
  },
]

function investigation(seed: IncidentSeed, index: number): Incident {
  const { pattern, ...fields } = seed
  const p = patterns[pattern]
  const device = devices.find((d) => d.id === seed.deviceId)!
  const summaries = [
    `Linked the observation to ${device.name}.`,
    `Selected contextual reference ${p.knowledgeId}.`,
    `Assigned ${seed.severity.toLowerCase()} priority for this example.`,
    p.check,
    'Limited the proposed review to the identified sample device.',
    'Prepared the sample incident summary and evidence references.',
  ]
  const agentRuns: AgentRun[] = agents.map((agent, i) => ({
    agentId: agent.id,
    status: 'Complete',
    durationMs: [42, 106, 64, 83, 49, 75][i],
    finding: summaries[i],
    evidence: [seed.id, i === 1 ? p.knowledgeId : seed.deviceId],
    error: null,
  }))
  const timeline = [
    {
      time: seed.time,
      title: 'Observation recorded',
      detail: `${seed.source} · ${device.name}`,
    },
    {
      time: shift(seed.time, 1),
      title: 'Detection classified',
      detail: p.stage2,
    },
    {
      time: shift(seed.time, 2),
      title: 'Evidence reviewed',
      detail: 'Sample agent trace attached.',
    },
  ]
  if (seed.status !== 'Open') {
    timeline.push({
      time: shift(seed.time, 240),
      title:
        seed.status === 'Resolved' ? 'Review closed' : 'Investigation opened',
      detail: 'Recorded by the preview analyst.',
    })
  }
  const shapState = seed.shapState ?? 'Available'
  return {
    ...fields,
    title: p.title,
    summary: p.summary,
    stage1: 'Suspicious',
    stage2: p.stage2,
    uncertainty: p.uncertainty,
    timeline,
    shapState,
    shap: shapState === 'Available' ? p.shap : [],
    shapOutput:
      shapState === 'Available'
        ? 'Illustrative class margin (log-odds), selected contributions only.'
        : null,
    agentRuns,
    knowledgeIds: [p.knowledgeId],
    notes:
      index === 1
        ? [
            {
              id: 'NOTE-1041',
              author: 'Preview analyst',
              time: shift(seed.time, 241),
              text: 'Maintenance schedule requested for this sample window.',
            },
          ]
        : [],
  }
}
const incidents = seeds.map(investigation)

const recommendations: Recommendation[] = [
  {
    id: 'REC-210',
    incidentId: 'INC-1042',
    category: 'Immediate containment',
    title: 'Limit traffic to the virtual camera',
    reason:
      'The burst is concentrated on a single device. A scoped lab rule can model the effect of containment.',
    evidence: ['INC-1042', 'CAM-04', 'KB-1498'],
    status: 'Awaiting approval',
    scope: 'Laboratory',
    requiresApproval: true,
    notes: [],
  },
  {
    id: 'REC-209',
    incidentId: 'INC-1041',
    category: 'Investigation',
    title: 'Verify the inventory schedule',
    reason:
      'A scheduled inventory job could explain the sample discovery pattern.',
    evidence: ['INC-1041', 'AIR-07', 'KB-1046'],
    status: 'Awaiting approval',
    scope: 'Laboratory',
    requiresApproval: true,
    notes: [],
  },
  {
    id: 'REC-208',
    incidentId: 'INC-1040',
    category: 'Prevention',
    title: 'Review management access policy',
    reason:
      'Repeated sample attempts targeted the gateway’s management service.',
    evidence: ['INC-1040', 'GW-01', 'KB-1110'],
    status: 'Approved',
    scope: 'Laboratory',
    requiresApproval: true,
    notes: [],
  },
  {
    id: 'REC-207',
    incidentId: 'INC-1038',
    category: 'Recovery',
    title: 'Verify sensor heartbeat',
    reason:
      'The last archived sensor event predates the current sample window.',
    evidence: ['INC-1038', 'ENV-09'],
    status: 'Awaiting approval',
    scope: 'Laboratory',
    requiresApproval: true,
    notes: [],
  },
  {
    id: 'REC-206',
    incidentId: 'INC-1037',
    category: 'Prevention',
    title: 'Record an access review',
    reason: 'Preserve the outcome of the sample review for future comparisons.',
    evidence: ['INC-1037', 'CAM-08'],
    status: 'Applied',
    scope: 'Laboratory',
    requiresApproval: true,
    notes: [],
  },
]

const activityProfile = [
  32, 28, 25, 23, 25, 32, 43, 58, 73, 87, 83, 93, 77, 84, 72, 68, 60, 54, 57,
  52, 49, 44, 41, 36,
]
const activityStart = Date.parse(asOf) - 7 * 24 * 3600_000
const traffic: TrafficBucket[] = Array.from({ length: 168 }, (_, index) => {
  const start = activityStart + index * 3600_000
  const time = new Date(start).toISOString()
  const hour = new Date(start).getUTCHours()
  const count = incidents.filter(
    (i) => i.time >= time && Date.parse(i.time) < start + 3600_000,
  ).length
  return {
    time,
    benign: activityProfile[hour] + (index % 5) * 3,
    threats: count ? count * 7 : 0,
  }
})

const flows: Flow[] = seeds.map((seed, i) => {
  const ip = devices.find((d) => d.id === seed.deviceId)!.ip!
  return {
    id: `FL-${904 - i}`,
    time: seed.time,
    src: '198.51.100.18',
    dst: ip,
    protocol: seed.pattern === 'volume' ? 'UDP' : 'TCP',
    deviceId: seed.deviceId,
    source: seed.source,
    bytes: 3240 + i * 180,
    packets: 30 + i * 2,
    incidentId: seed.id,
  }
})
flows.push(
  {
    id: 'FL-908',
    time: stamp('25', '11:59'),
    src: '192.0.2.17',
    dst: '192.0.2.3',
    protocol: 'MQTT',
    packets: 6,
    bytes: 720,
    deviceId: 'AIR-07',
    source: 'Virtual device',
    incidentId: null,
  },
  {
    id: 'FL-907',
    time: stamp('25', '11:58'),
    src: '192.0.2.15',
    dst: '192.0.2.3',
    protocol: 'MQTT',
    packets: 4,
    bytes: 420,
    deviceId: 'ENV-05',
    source: 'Virtual device',
    incidentId: null,
  },
  {
    id: 'FL-906',
    time: stamp('25', '11:56'),
    src: '192.0.2.18',
    dst: '192.0.2.1',
    protocol: 'TCP',
    packets: 18,
    bytes: 3180,
    deviceId: 'CAM-08',
    source: 'Virtual device',
    incidentId: null,
  },
)
flows.sort((a, b) => b.time.localeCompare(a.time))

const reports: Report[] = incidents.map((i) => ({
  id: i.id.replace('INC-', 'RPT-'),
  incidentId: i.id,
  title: i.title + ' investigation',
  time: shift(i.time, 3),
}))
const logs: LogEntry[] = incidents.map((i) => ({
  id: i.id.replace('INC-', 'EV-'),
  time: i.time,
  kind: 'Activity',
  actor: 'Preview pipeline',
  message: i.title + ' recorded',
  incidentId: i.id,
}))
logs.push(
  {
    id: 'EV-210',
    time: stamp('25', '11:45'),
    kind: 'Response',
    actor: 'Response planning',
    message: 'Requested review of the virtual camera rule.',
    incidentId: 'INC-1042',
  },
  {
    id: 'EV-209',
    time: stamp('25', '10:22'),
    kind: 'Audit',
    actor: 'Preview analyst',
    message: 'Opened a sample investigation.',
    incidentId: 'INC-1041',
  },
  {
    id: 'EV-208',
    time: stamp('25', '08:40'),
    kind: 'Response',
    actor: 'Preview analyst',
    message: 'Approved a laboratory access review.',
    incidentId: 'INC-1040',
  },
  {
    id: 'EV-207',
    time: stamp('24', '12:27'),
    kind: 'Audit',
    actor: 'Preview analyst',
    message: 'Closed the sample loading bay review.',
    incidentId: 'INC-1037',
  },
)
logs.sort((a, b) => b.time.localeCompare(a.time))

const models: ModelInfo[] = [
  {
    id: 'binary',
    name: 'Binary detector',
    stage: 'Stage 1',
    purpose:
      'Separates benign observations from potentially suspicious traffic.',
    limitation: 'A suspicious prediction requires investigation.',
  },
  {
    id: 'multi',
    name: 'Attack classifier',
    stage: 'Stage 2',
    purpose:
      'Assigns a candidate attack class to traffic flagged by stage one.',
    limitation: 'Novel behavior may fall outside the trained classes.',
  },
].map((m) => ({
  ...m,
  version: null,
  readiness: 'Illustrative',
  features: 39,
  dataset: 'CICIoT2023',
  evaluation: null,
  inferenceMs: null,
}))

export const sample: WorkspaceData = {
  asOf,
  devices,
  links,
  incidents,
  agents,
  recommendations,
  knowledge,
  traffic,
  flows,
  logs,
  reports,
  models,
  notices: [
    {
      id: 'N-42',
      time: stamp('25', '11:45'),
      title: 'Review requested',
      detail: 'The virtual camera response is awaiting approval.',
      incidentId: 'INC-1042',
      read: false,
    },
    {
      id: 'N-41',
      time: stamp('25', '10:22'),
      title: 'Investigation updated',
      detail: 'An analyst added a note to the controller investigation.',
      incidentId: 'INC-1041',
      read: false,
    },
    {
      id: 'N-40',
      time: stamp('25', '08:40'),
      title: 'Approval recorded',
      detail: 'The gateway access review has sample approval.',
      incidentId: 'INC-1040',
      read: true,
    },
  ],
  vitals: {
    cpu: 23,
    ram: 41,
    backend: 'Preview',
    database: 'Preview',
    model: 'Illustrative',
    monitoring: 'Stopped',
    provider: 'Offline preview',
  },
  interfaces: [
    {
      id: 'lab-mesh',
      name: 'Virtual device network',
      source: 'Virtual device',
      available: true,
    },
    {
      id: 'archived-flows',
      name: 'Archived example flows',
      source: 'Dataset replay',
      available: true,
    },
  ],
}
