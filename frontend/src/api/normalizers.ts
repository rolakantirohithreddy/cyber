import type {
  Agent,
  AgentRun,
  Device,
  Flow,
  Incident,
  KnowledgeEntry,
  Link,
  LogEntry,
  ModelInfo,
  NetworkInterface,
  Notice,
  ObservationSource,
  Recommendation,
  Report,
  TrafficBucket,
  Vitals,
  WorkspaceData,
} from '../data/types'

export function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

export function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

export function str(value: unknown, fallback = ''): string {
  return typeof value === 'string'
    ? value
    : typeof value === 'number' || typeof value === 'boolean'
      ? String(value)
      : fallback
}

export function num(value: unknown, fallback: number | null = null): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value)
    if (Number.isFinite(parsed)) return parsed
  }
  return fallback
}

export function ensureIsoUtc(raw: unknown, fallbackMs = Date.now()): string {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const ms = raw > 1e12 ? raw : raw * 1000
    const d = new Date(ms)
    if (Number.isFinite(d.getTime())) return d.toISOString()
  }
  if (typeof raw === 'string' && raw.trim()) {
    let text = raw.trim().replace(' ', 'T')
    if (/^\d{4}-\d{2}-\d{2}$/.test(text)) text += 'T00:00:00Z'
    else if (!/(Z|[+-]\d{2}:?\d{2})$/i.test(text)) text += 'Z'
    const parsed = new Date(text)
    if (Number.isFinite(parsed.getTime())) return parsed.toISOString()
  }
  return new Date(fallbackMs).toISOString()
}

export function userIdFromEmail(email: string): string {
  const clean = email.trim().toLowerCase()
  return 'usr-' + clean.replace(/[^a-z0-9]+/g, '-')
}

export function mapSource(raw: unknown): ObservationSource {
  const text = str(raw).toLowerCase()
  if (
    text.includes('virtual') ||
    text.includes('camera') ||
    text.includes('lab') ||
    text.includes('security_test')
  )
    return 'Virtual device'
  if (text.includes('replay') || text.includes('dataset'))
    return 'Dataset replay'
  if (text.includes('pcap') || text.includes('capture') || text.includes('offline'))
    return 'Offline capture'
  return 'Live monitoring'
}

export function mapDeviceType(
  rawType: unknown,
  isGateway = false,
  nameHint = '',
): Device['type'] {
  if (isGateway) return 'Gateway'
  const text = (str(rawType) + ' ' + nameHint).toLowerCase()
  if (text.includes('gateway') || text.includes('router') || text.includes('ap'))
    return 'Gateway'
  if (text.includes('camera') || text.includes('cam') || text.includes('nvr'))
    return 'Camera'
  if (text.includes('plug') || text.includes('switch') || text.includes('control'))
    return 'Controller'
  if (text.includes('hub') || text.includes('bridge') || text.includes('node'))
    return 'Hub'
  if (text.includes('meter') || text.includes('power')) return 'Meter'
  return 'Sensor'
}

export function mapSeverity(
  label: unknown,
  riskScore?: number | null,
): Incident['severity'] {
  const clean = str(label).trim().toLowerCase()
  if (clean === 'critical') return 'Critical'
  if (clean === 'high') return 'High'
  if (clean === 'medium') return 'Medium'
  if (clean === 'low') return 'Low'
  const score = riskScore ?? 0
  if (score >= 85) return 'Critical'
  if (score >= 65) return 'High'
  if (score >= 35) return 'Medium'
  return 'Low'
}

export function mapIncidentStatus(
  status: unknown,
  mitigated?: boolean,
): Incident['status'] {
  const clean = str(status).trim().toLowerCase()
  if (
    ['contained', 'verified', 'resolved', 'dismissed', 'rejected'].includes(clean)
  )
    return 'Resolved'
  if (clean === 'rolled back' || clean === 'failed') return 'Open'
  if (mitigated) return 'Resolved'
  if (
    ['analyzing', 'investigating', 'approved', 'responding'].includes(clean)
  )
    return 'Investigating'
  return 'Open'
}

export function normalizeConfidence(raw: unknown): number | null {
  const val = num(raw)
  if (val === null) return null
  const unit = val > 1 ? val / 100 : val
  return Math.max(0, Math.min(1, Number(unit.toFixed(4))))
}

export function normalizeRisk(raw: unknown): number | null {
  const val = num(raw)
  if (val === null) return null
  return Math.max(0, Math.min(100, Number(val.toFixed(1))))
}

export const defaultAgents: Agent[] = [
  { id: 'rag', name: 'RAG Agent', role: 'Threat knowledge grounding', dependsOn: [] },
  {
    id: 'evidence',
    name: 'Evidence Agent',
    role: 'TreeSHAP feature attribution',
    dependsOn: ['rag'],
  },
  {
    id: 'risk',
    name: 'Risk Agent',
    role: 'Asset impact & severity scoring',
    dependsOn: ['evidence'],
  },
  {
    id: 'mitigation',
    name: 'Mitigation Agent',
    role: 'Containment proposal generation',
    dependsOn: ['risk'],
  },
  {
    id: 'validation',
    name: 'Validation Agent',
    role: 'Guardrail & false-positive check',
    dependsOn: ['mitigation'],
  },
  {
    id: 'report',
    name: 'Report Agent',
    role: 'Executive & analyst summary',
    dependsOn: ['validation'],
  },
]

function mapAgentStatus(raw: unknown): AgentRun['status'] {
  const clean = str(raw).trim().toLowerCase()
  if (
    clean === 'completed' ||
    clean === 'complete' ||
    clean === 'done' ||
    clean === 'success' ||
    clean === 'fallback'
  )
    return 'Complete'
  if (clean === 'running' || clean === 'in_progress') return 'Running'
  if (clean === 'failed' || clean === 'error') return 'Failed'
  if (clean === 'skipped') return 'Skipped'
  return 'Pending'
}

function clampCoord(val: number): number {
  return Math.max(0.08, Math.min(0.92, Number(val.toFixed(3))))
}

export function normalizeDevicesAndLinks(
  discoveredRaw: unknown,
  remoteNodesRaw: unknown,
  incidentsRaw: unknown,
  asOf: string,
): { devices: Device[]; links: Link[] } {
  const devices: Device[] = []
  const byIp = new Map<string, string>()
  const byId = new Set<string>()
  const rawList = asArray(discoveredRaw)
  const totalRing = Math.max(1, rawList.length)
  let ringIdx = 0

  for (const item of rawList) {
    const r = asRecord(item)
    if (!r) continue
    const ip = str(r.ip) || null
    const isGw = Boolean(r.is_gateway)
    const id = str(r.id) || str(r.trusted_id) || (ip ? 'dev-' + ip : `dev-${devices.length + 1}`)
    if (byId.has(id)) continue
    byId.add(id)
    const name =
      str(r.nickname) ||
      str(r.hostname) ||
      str(r.vendor) ||
      (isGw ? 'Primary Gateway' : ip || id)
    const type = mapDeviceType(r.device_type, isGw, name)
    let x = 0.5
    let y = 0.5
    if (!isGw) {
      const angle = (ringIdx / totalRing) * Math.PI * 2 - Math.PI / 2
      ringIdx++
      x = clampCoord(0.5 + Math.cos(angle) * 0.34)
      y = clampCoord(0.5 + Math.sin(angle) * 0.33)
    }
    if (ip) byIp.set(ip, id)
    devices.push({
      id,
      name,
      type,
      ip,
      status: r.is_offline ? 'Offline' : 'Online',
      lastSeen: asOf,
      source: 'Live monitoring',
      location:
        str(r.description) ||
        (isGw ? 'Network gateway interface' : str(r.vendor) || 'Discovered LAN host'),
      x,
      y,
    })
  }

  // Merge paired remote nodes and their endpoints
  for (const node of asArray(remoteNodesRaw)) {
    const nr = asRecord(node)
    if (!nr) continue
    const code = str(nr.pairing_code) || str(nr.hostname) || `remote-${devices.length + 1}`
    const nodeId = 'remote-' + code
    const srcIp = str(nr.source_ip) || null
    const ageSec = num(nr.last_seen_seconds_ago, 0) ?? 0
    const lastSeen = new Date(Date.now() - Math.max(0, ageSec) * 1000).toISOString()
    if (!byId.has(nodeId)) {
      byId.add(nodeId)
      if (srcIp && !byIp.has(srcIp)) byIp.set(srcIp, nodeId)
      const angle = (devices.length * 1.1) % (Math.PI * 2)
      devices.push({
        id: nodeId,
        name: str(nr.hostname) || `Remote Collector (${code})`,
        type: 'Hub',
        ip: srcIp,
        status: nr.is_active ? 'Online' : 'Offline',
        lastSeen,
        source: 'Live monitoring',
        location: nr.monitoring_enabled ? 'Remote IoT agent (monitoring active)' : 'Remote IoT agent',
        x: clampCoord(0.5 + Math.cos(angle) * 0.4),
        y: clampCoord(0.5 + Math.sin(angle) * 0.38),
      })
    }
    for (const rd of asArray(nr.devices)) {
      const dr = asRecord(rd)
      if (!dr) continue
      const rIp = str(dr.ip) || null
      const rId = str(dr.id) || (rIp ? `remdev-${rIp}` : `${nodeId}-${devices.length}`)
      if (byId.has(rId)) continue
      byId.add(rId)
      if (rIp && !byIp.has(rIp)) byIp.set(rIp, rId)
      const angle = (devices.length * 0.95) % (Math.PI * 2)
      devices.push({
        id: rId,
        name: str(dr.hostname) || str(dr.name) || rIp || rId,
        type: mapDeviceType(dr.device_type, false, str(dr.name)),
        ip: rIp,
        status: dr.is_offline ? 'Offline' : nr.is_active ? 'Online' : 'Offline',
        lastSeen,
        source: 'Live monitoring',
        location: `Reported by ${str(nr.hostname) || nodeId}`,
        x: clampCoord(0.5 + Math.cos(angle) * 0.42),
        y: clampCoord(0.5 + Math.sin(angle) * 0.4),
      })
    }
  }

  // Ensure every incident source IP (including virtual camera loopback or replay IPs) resolves to a Device entry
  for (const inc of asArray(incidentsRaw)) {
    const ir = asRecord(inc)
    if (!ir) continue
    const ip = str(ir.source_ip).trim() || str(ir.destination_ip).trim()
    if (!ip || byIp.has(ip)) continue
    const src = mapSource(ir.source)
    const id = ip === '127.0.0.1' || ip === '::1' ? 'iot-cam-01' : 'obs-' + ip.replace(/[^a-zA-Z0-9]+/g, '-')
    if (!byId.has(id)) {
      byId.add(id)
      const angle = (devices.length * 0.85) % (Math.PI * 2)
      devices.push({
        id,
        name: id === 'iot-cam-01' ? 'Virtual IP Camera (iot-cam-01)' : `Observed Host ${ip}`,
        type: id === 'iot-cam-01' ? 'Camera' : 'Sensor',
        ip,
        status: 'Online',
        lastSeen: ensureIsoUtc(ir.last_seen_at || ir.timestamp, Date.now()),
        source: src,
        location: id === 'iot-cam-01' ? 'Local sandboxed camera lab (127.0.0.1)' : `Observed via ${src}`,
        x: clampCoord(0.5 + Math.cos(angle) * 0.36),
        y: clampCoord(0.5 + Math.sin(angle) * 0.35),
      })
    }
    byIp.set(ip, id)
  }

  // Guarantee at least one gateway anchor if no LAN host is discovered yet
  if (!devices.length) {
    devices.push({
      id: 'gateway-host',
      name: 'KRONOS Collector Host',
      type: 'Gateway',
      ip: '127.0.0.1',
      status: 'Online',
      lastSeen: asOf,
      source: 'Live monitoring',
      location: 'Primary local collector interface',
      x: 0.5,
      y: 0.5,
    })
  }

  const gateway = devices.find((d) => d.type === 'Gateway') ?? devices[0]
  const links: Link[] = []
  for (const d of devices) {
    if (d.id === gateway.id) continue
    links.push({
      source: gateway.id,
      target: d.id,
      basis: d.source === 'Live monitoring' ? 'Observed' : 'Configured',
    })
  }
  return { devices, links }
}

export function resolveDeviceIdForIp(
  ip: string | null | undefined,
  devices: Device[],
): string {
  const clean = (ip ?? '').trim()
  const match = devices.find((d) => d.ip === clean)
  if (match) return match.id
  if (clean === '127.0.0.1' || clean === '::1') {
    const cam = devices.find((d) => d.id === 'iot-cam-01')
    if (cam) return cam.id
  }
  return (devices[0]?.id) || 'gateway-host'
}

export function normalizeKnowledge(raw: unknown): {
  entries: KnowledgeEntry[]
  byAttack: Map<string, string>
} {
  const root = asRecord(raw)
  const list = asArray(root ? root.entries : raw)
  const entries: KnowledgeEntry[] = []
  const byAttack = new Map<string, string>()

  for (let i = 0; i < list.length; i++) {
    const item = asRecord(list[i])
    if (!item) continue
    const title = str(item.attack_type) || str(item.technique_name) || `Threat Vector ${i + 1}`
    const mitre = str(item.mitre_technique)
    const id = mitre
      ? `${mitre}-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
      : `kb-${i + 1}`
    const rawUrl = str(item.source_url).trim()
    const url = /^https?:\/\//i.test(rawUrl)
      ? rawUrl
      : 'https://attack.mitre.org/matrices/ics/'
    const desc = str(item.description) || str(item.typical_impact) || `${title} behavioral signature.`
    const impact = str(item.typical_impact)
    const defense = [
      str(item.recommended_mitigation),
      str(item.nist_reference) ? `NIST: ${str(item.nist_reference)}` : '',
      str(item.cisa_reference) ? `CISA: ${str(item.cisa_reference)}` : '',
    ]
      .filter(Boolean)
      .join(' · ')
    entries.push({
      id,
      title: mitre ? `${title} (${mitre})` : title,
      category: str(item.category) || 'Network Attack',
      description: impact ? `${desc} Typical impact: ${impact}` : desc,
      defense: defense || 'Inspect anomalous device traffic and isolate affected segment if verified.',
      source: mitre ? `MITRE ATT&CK ${mitre}` : 'KRONOS Knowledge Base',
      url,
    })
    byAttack.set(title.toLowerCase(), id)
  }

  return { entries, byAttack }
}

export function normalizeSingleIncident(
  rowRaw: unknown,
  detailRaw: unknown,
  tracesRaw: unknown,
  devices: Device[],
  knowledgeByAttack: Map<string, string>,
  knowledge: KnowledgeEntry[],
): { incident: Incident; recommendation: Recommendation | null; hostMitigation?: boolean } | null {
  const row = asRecord(rowRaw)
  if (!row) return null
  const detail = asRecord(detailRaw)
  const id = str(row.id)
  if (!id) return null

  const attack = str(row.attack_type) || 'Suspicious Flow'
  const srcIp = str(row.source_ip) || 'unknown'
  const dstIp = str(row.destination_ip) || ''
  const srcKind = mapSource(row.source)
  const time = ensureIsoUtc(row.timestamp || row.created_at)
  const severity = mapSeverity(row.risk_label, num(row.risk_score))
  const status = mapIncidentStatus(row.status, Boolean(row.mitigated))
  const conf = normalizeConfidence(row.confidence)
  const risk = normalizeRisk(row.risk_score)
  const deviceId = resolveDeviceIdForIp(srcIp, devices)

  const s1Prob = normalizeConfidence(detail?.stage1_probability)
  const s2Prob = normalizeConfidence(detail?.stage2_probability)
  const s1Pred = str(detail?.stage1_prediction) || (attack === 'Benign' ? 'Benign' : 'Attack')
  const s2Pred = str(detail?.stage2_prediction) || attack

  const stage1 =
    s1Prob !== null
      ? `${s1Pred} (${(s1Prob * 100).toFixed(1)}% anomaly score)`
      : attack === 'Benign'
        ? 'Benign baseline'
        : 'Flagged by Stage 1 detector'
  const stage2 =
    s2Prob !== null
      ? `${s2Pred} (${(s2Prob * 100).toFixed(1)}% class probability)`
      : attack

  const validationObj = asRecord(detail?.validation)
  const riskObj = asRecord(detail?.risk_assessment)
  const uncertaintyParts = [
    str(validationObj?.caveat),
    str(validationObj?.reason),
    str(riskObj?.rationale),
  ].filter(Boolean)
  const uncertainty =
    uncertaintyParts.join(' ') ||
    (conf !== null && conf < 0.7
      ? 'Moderate model confidence; corroborate TreeSHAP features and packet telemetry before containment.'
      : 'Evaluated via two-stage XGBoost pipeline; analyst verification recommended before host firewall changes.')

  const shapItems = asArray(detail?.top_features).map((f) => {
    const fr = asRecord(f)
    const featName = str(fr?.feature) || 'feature'
    const val = num(fr?.shap_value ?? fr?.contribution, 0) ?? 0
    const obsVal = num(fr?.value)
    const sigma = num(fr?.deviation_sigmas)
    const dir = str(fr?.direction)
    const explParts = [
      obsVal !== null ? `observed ${obsVal.toFixed(3)}` : '',
      sigma !== null ? `${sigma > 0 ? '+' : ''}${sigma.toFixed(2)} sigma vs benign baseline` : '',
      dir ? `direction: ${dir}` : '',
    ].filter(Boolean)
    return {
      feature: featName,
      value: Number(val.toFixed(4)),
      explanation: explParts.join(' · ') || 'SHAP feature contribution toward Stage 1/2 verdict.',
    }
  })

  const detailLoaded = Boolean(detail)
  const shapState: Incident['shapState'] = shapItems.length
    ? 'Available'
    : attack.toLowerCase() === 'benign'
      ? 'Not applicable'
      : detailLoaded
        ? 'Unavailable'
        : 'Pending'

  const traces = asArray(tracesRaw).map((t) => {
    const tr = asRecord(t)
    const agentName = str(tr?.agent_name).toLowerCase() || 'rag'
    const inputSum = str(tr?.input_summary)
    const outSum = str(tr?.output_summary)
    const err = str(tr?.error_message) || null
    return {
      agentId: agentName,
      status: mapAgentStatus(tr?.status),
      durationMs: num(tr?.latency_ms),
      finding: outSum || `Agent ${agentName} recorded trace.`,
      evidence: inputSum ? [inputSum] : [],
      error: err,
    } satisfies AgentRun
  })

  const notesList = asArray(detail?.notes).map((nItem, idx) => {
    const nr = asRecord(nItem)
    return {
      id: str(nr?.id) || `note-${id}-${idx}`,
      text: str(nr?.note) || '',
      author: str(nr?.author_email) || 'Analyst',
      time: ensureIsoUtc(nr?.created_at),
    }
  })

  const timeline: Incident['timeline'] = [
    {
      time,
      title: `${attack} detected`,
      detail: `${srcIp}${dstIp ? ' -> ' + dstIp : ''} via ${str(row.protocol) || 'IP'} (${srcKind})`,
    },
  ]
  for (const act of asArray(detail?.mitigation_actions)) {
    const ar = asRecord(act)
    if (!ar) continue
    timeline.push({
      time: ensureIsoUtc(ar.executed_at || ar.created_at || time),
      title: `Mitigation ${str(ar.status) || 'action'}`,
      detail: `${str(ar.action_type) || 'Block'} on ${str(ar.target) || srcIp}${ar.is_simulated ? ' (Simulated)' : ''}`,
    })
    if (ar.rolled_back_at) {
      timeline.push({
        time: ensureIsoUtc(ar.rolled_back_at),
        title: 'Mitigation rolled back',
        detail: `Restored access for ${str(ar.target) || srcIp}`,
      })
    }
  }

  const matchedKbIds: string[] = []
  const directKb = knowledgeByAttack.get(attack.toLowerCase())
  if (directKb) matchedKbIds.push(directKb)
  else {
    const fuzzy = knowledge.find((k) =>
      k.title.toLowerCase().includes(attack.split(/[-_]/)[0].toLowerCase()),
    )
    if (fuzzy) matchedKbIds.push(fuzzy.id)
  }

  const incident: Incident = {
    id,
    title: `${attack} from ${srcIp}`,
    deviceId,
    time,
    severity,
    status,
    source: srcKind,
    summary:
      str(row.evidence_summary) ||
      str(detail?.full_report) ||
      `${attack} flow observed from ${srcIp}${dstIp ? ' toward ' + dstIp : ''}.`,
    confidence: conf,
    risk,
    stage1,
    stage2,
    uncertainty,
    timeline,
    shap: shapItems,
    shapState,
    shapOutput: shapItems.length ? `${attack} prediction contribution` : null,
    agentRuns: traces,
    knowledgeIds: matchedKbIds,
    notes: notesList,
  }

  let recommendation: Recommendation | null = null
  if (attack.toLowerCase() !== 'benign') {
    const mitPlan = asRecord(detail?.mitigation_plan)
    const actions = asArray(detail?.mitigation_actions)
    const latestAction = asRecord(actions[0])
    const backendStatus = str(row.status).trim().toLowerCase()
    const actionStatusStr = str(latestAction?.status).trim().toLowerCase()

    let recStatus: Recommendation['status'] = 'Awaiting approval'
    if (latestAction?.rolled_back_at || actionStatusStr === 'rolled back' || backendStatus === 'rolled back')
      recStatus = 'Rolled back'
    else if (row.mitigated || ['executed', 'simulated', 'applied', 'mitigated'].includes(actionStatusStr))
      recStatus = 'Applied'
    else if (backendStatus === 'rejected' || backendStatus === 'dismissed')
      recStatus = 'Rejected'
    else if (backendStatus === 'approved')
      recStatus = 'Approved'

    const isLabSource = srcKind === 'Virtual device' || srcKind === 'Dataset replay'
    const isSimulated = latestAction ? Boolean(latestAction.is_simulated) : isLabSource
    const planTitle =
      str(mitPlan?.recommended_action) ||
      str(mitPlan?.action) ||
      `Contain traffic from ${srcIp}`
    const planReason =
      str(mitPlan?.rationale) ||
      str(mitPlan?.summary) ||
      `Block or isolate source ${srcIp} following ${attack} detection (risk ${risk ?? 'N/A'}/100).`

    const recEvidence: string[] = [
      `Attack classification: ${attack}`,
      `Source host: ${srcIp}`,
    ]
    if (shapItems[0]) recEvidence.push(`Top SHAP driver: ${shapItems[0].feature} (${shapItems[0].value})`)
    if (row.evidence_summary) recEvidence.push(str(row.evidence_summary).slice(0, 220))

    recommendation = {
      id: 'rec-' + id,
      incidentId: id,
      category: severity === 'Critical' || severity === 'High' ? 'Immediate containment' : 'Investigation',
      title: planTitle,
      reason: planReason,
      evidence: recEvidence,
      status: recStatus,
      scope: isSimulated ? 'Laboratory' : 'Physical network',
      requiresApproval: true,
      notes: notesList,
    }
  }

  return { incident, recommendation }
}

export function normalizeTrafficAndFlows(
  timelineRaw: unknown,
  incidents: Incident[],
  devices: Device[],
): { traffic: TrafficBucket[]; flows: Flow[] } {
  const root = asRecord(timelineRaw)
  const samples = asArray(root?.samples)
  const bucketsMap = new Map<string, { benign: number; threats: number }>()
  const flows: Flow[] = []

  for (let i = 0; i < samples.length; i++) {
    const s = asRecord(samples[i])
    if (!s) continue
    const ts = ensureIsoUtc(s.timestamp)
    const minuteKey = ts.slice(0, 16) + ':00.000Z'
    const pred = str(s.prediction || 'Benign')
    const isThreat = pred.toLowerCase() !== 'benign'
    const rate = Math.max(0, Math.round(num(s.packet_rate, 1) ?? 1))
    const prev = bucketsMap.get(minuteKey) ?? { benign: 0, threats: 0 }
    if (isThreat) prev.threats += Math.max(1, Math.round(rate / 10))
    else prev.benign += Math.max(1, Math.round(rate / 10))
    bucketsMap.set(minuteKey, prev)

    const srcIp = str(s.source_ip) || '127.0.0.1'
    const devId = resolveDeviceIdForIp(srcIp, devices)
    const matchedInc = incidents.find((inc) => inc.deviceId === devId && Math.abs(Date.parse(inc.time) - Date.parse(ts)) < 60000)
    flows.push({
      id: 'flow-' + (str(s.id) || String(i + 1)),
      time: ts,
      deviceId: devId,
      src: srcIp,
      dst: '127.0.0.1',
      protocol: isThreat ? 'TCP/Alert' : 'TCP',
      packets: Math.max(1, rate),
      bytes: Math.max(64, rate * 128),
      source: devId === 'iot-cam-01' ? 'Virtual device' : 'Live monitoring',
      incidentId: matchedInc?.id ?? null,
    })
  }

  // Ensure incidents also appear in traffic buckets even if samples list is short
  for (const inc of incidents) {
    const minuteKey = inc.time.slice(0, 16) + ':00.000Z'
    const prev = bucketsMap.get(minuteKey) ?? { benign: 0, threats: 0 }
    prev.threats += 1
    bucketsMap.set(minuteKey, prev)
  }

  const traffic: TrafficBucket[] = Array.from(bucketsMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-48)
    .map(([time, counts]) => ({ time, benign: counts.benign, threats: counts.threats }))

  return { traffic, flows: flows.slice(-200).reverse() }
}

export function normalizeLogs(raw: unknown): LogEntry[] {
  return asArray(raw)
    .map((item, idx): LogEntry | null => {
      const r = asRecord(item)
      if (!r) return null
      const cat = str(r.category).toLowerCase()
      const act = str(r.action).toLowerCase()
      let kind: LogEntry['kind'] = 'Activity'
      if (cat.includes('mitigat') || act.includes('mitigat') || act.includes('rollback'))
        kind = 'Response'
      else if (cat.includes('auth') || cat.includes('admin') || cat.includes('settings') || cat.includes('audit'))
        kind = 'Audit'
      const targetType = str(r.target_type).toLowerCase()
      const targetId = str(r.target_id)
      const incidentId = targetType.includes('incident') && targetId ? targetId : null
      return {
        id: 'log-' + (str(r.id) || String(idx + 1)),
        time: ensureIsoUtc(r.timestamp),
        kind,
        actor: str(r.actor_email) || 'system',
        message: [str(r.action), str(r.details)].filter(Boolean).join(' · ') || 'System event logged.',
        incidentId,
      }
    })
    .filter((x): x is LogEntry => Boolean(x))
}

export function normalizeNotices(raw: unknown): Notice[] {
  return asArray(raw)
    .map((item, idx): Notice | null => {
      const r = asRecord(item)
      if (!r) return null
      const incRaw = r.incident_id
      return {
        id: str(r.id) || `notice-${idx + 1}`,
        time: ensureIsoUtc(r.created_at),
        title: str(r.title) || 'Security Notification',
        detail: str(r.message) || '',
        incidentId: incRaw !== null && incRaw !== undefined && str(incRaw) ? str(incRaw) : null,
        read: Boolean(r.is_read),
      }
    })
    .filter((x): x is Notice => Boolean(x))
}

export function normalizeModels(modelInfoRaw: unknown, vitalsRaw: unknown): ModelInfo[] {
  const m = asRecord(modelInfoRaw)
  const v = asRecord(vitalsRaw)
  const ml = asRecord(v?.ml_engine)
  const db = asRecord(v?.database)
  const nFeatures = num(m?.n_features, 39) ?? 39
  const nClasses = num(m?.n_attack_classes, 33) ?? 33
  const dataset = str(m?.dataset) || 'CICIoT2023'
  const version = str(m?.model_version) || str(m?.model_timestamp) || 'XGBoost-2stage'
  const loaded = ml?.loaded !== false
  const latency = num(db?.avg_pipeline_latency_ms)

  return [
    {
      id: 'stage1-binary',
      name: 'Stage 1 · Binary Anomaly Gate',
      stage: 'Stage 1',
      purpose: 'Distinguishes normal baseline IoT flows from anomalous or malicious traffic.',
      version,
      readiness: loaded ? 'Loaded · Calibrated' : 'Unavailable',
      features: nFeatures,
      dataset,
      evaluation: 'Platt-calibrated XGBoost binary classifier with TreeSHAP explanations.',
      inferenceMs: latency,
      limitation: 'Evaluated on 39 ordered flow features; unseen protocols or sparse windows can lower confidence.',
    },
    {
      id: 'stage2-multiclass',
      name: `Stage 2 · ${nClasses}-Class Attack Classifier`,
      stage: 'Stage 2',
      purpose: `Assigns specific attack family across ${nClasses} documented CICIoT2023 threat classes.`,
      version,
      readiness: loaded ? 'Loaded · Ready' : 'Unavailable',
      features: nFeatures,
      dataset,
      evaluation: `Triggered automatically when Stage 1 exceeds calibrated anomaly threshold.`,
      inferenceMs: latency,
      limitation: 'Class labels reflect CICIoT2023 taxonomy; novel attack variants map to nearest signature.',
    },
  ]
}

export function normalizeVitals(vitalsRaw: unknown, providerRaw?: unknown): Vitals {
  const v = asRecord(vitalsRaw)
  const host = asRecord(v?.host)
  const db = asRecord(v?.database)
  const ml = asRecord(v?.ml_engine)
  const mon = asRecord(v?.monitoring)
  const llm = asRecord(providerRaw) ?? asRecord(v?.llm_provider)

  const cpuVal = num(host?.cpu_percent)
  const ramVal = num(host?.memory_percent)
  const llmStatus = str(llm?.status).toLowerCase()
  const llmProv = str(llm?.provider)
  const llmModel = str(llm?.model)
  const providerLabel =
    llmStatus === 'available' || llmProv === 'gemini'
      ? `Google Gemini${llmModel ? ' · ' + llmModel : ''}`
      : 'Offline Grounded Engine (local knowledge fallback)'

  return {
    cpu: cpuVal !== null ? Math.max(0, Math.min(100, Math.round(cpuVal))) : null,
    ram: ramVal !== null ? Math.max(0, Math.min(100, Math.round(ramVal))) : null,
    backend: 'Connected · FastAPI',
    database: str(db?.status) || 'SQLite Ready',
    model: ml?.loaded === false ? 'Unavailable' : 'Loaded · Two-stage XGBoost',
    monitoring: mon?.monitoring_active || mon?.active ? 'Running' : 'Stopped',
    provider: providerLabel,
  }
}

export function normalizeInterfaces(raw: unknown): NetworkInterface[] {
  return asArray(raw)
    .map((item, idx): NetworkInterface | null => {
      const r = asRecord(item)
      if (!r) return null
      const id = str(r.name) || str(r.friendly_name) || `iface-${idx + 1}`
      const friendly = str(r.friendly_name) || id
      const ip = str(r.ip) || str(r.ip_address)
      const isLoop = Boolean(r.is_loopback) || id.toLowerCase().includes('loopback') || ip === '127.0.0.1'
      return {
        id,
        name: ip ? `${friendly} (${ip})` : friendly,
        source: isLoop ? 'Virtual device' : 'Live monitoring',
        available: r.is_up !== false,
      }
    })
    .filter((x): x is NetworkInterface => Boolean(x))
}

export function normalizeWorkspaceBundle(parts: {
  devicesRaw: unknown
  remoteNodesRaw: unknown
  incidentsRaw: unknown
  incidentDetails: Map<string, { detail: unknown; traces: unknown }>
  knowledgeRaw: unknown
  timelineRaw: unknown
  logsRaw: unknown
  noticesRaw: unknown
  modelInfoRaw: unknown
  vitalsRaw: unknown
  providerStatusRaw: unknown
  interfacesRaw: unknown
}): WorkspaceData {
  const asOf = new Date().toISOString()
  const { entries: knowledge, byAttack } = normalizeKnowledge(parts.knowledgeRaw)
  const { devices, links } = normalizeDevicesAndLinks(
    parts.devicesRaw,
    parts.remoteNodesRaw,
    parts.incidentsRaw,
    asOf,
  )

  const incidents: Incident[] = []
  const recommendations: Recommendation[] = []
  const reports: Report[] = []

  for (const rawRow of asArray(parts.incidentsRaw)) {
    const r = asRecord(rawRow)
    const id = str(r?.id)
    if (!id) continue
    const hydrated = parts.incidentDetails.get(id)
    const normalized = normalizeSingleIncident(
      rawRow,
      hydrated?.detail ?? null,
      hydrated?.traces ?? [],
      devices,
      byAttack,
      knowledge,
    )
    if (!normalized) continue
    incidents.push(normalized.incident)
    if (normalized.recommendation) recommendations.push(normalized.recommendation)
    reports.push({
      id: 'rep-' + normalized.incident.id,
      incidentId: normalized.incident.id,
      title: `${normalized.incident.title} · Analyst PDF Report`,
      time: normalized.incident.time,
    })
  }

  const { traffic, flows } = normalizeTrafficAndFlows(
    parts.timelineRaw,
    incidents,
    devices,
  )

  return {
    asOf,
    devices,
    links,
    incidents,
    agents: defaultAgents,
    recommendations,
    knowledge,
    traffic,
    flows,
    logs: normalizeLogs(parts.logsRaw),
    notices: normalizeNotices(parts.noticesRaw),
    reports,
    models: normalizeModels(parts.modelInfoRaw, parts.vitalsRaw),
    vitals: normalizeVitals(parts.vitalsRaw, parts.providerStatusRaw),
    interfaces: normalizeInterfaces(parts.interfacesRaw),
  }
}
