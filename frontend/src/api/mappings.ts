import {
  asArray,
  asRecord,
  ensureIsoUtc,
  normalizeInterfaces,
  normalizeKnowledge,
  normalizeLogs,
  normalizeModels,
  normalizeNotices,
  normalizeTrafficAndFlows,
  normalizeVitals,
  num,
  str,
  userIdFromEmail,
} from './normalizers'

export interface EndpointRunContext {
  body: unknown
  rawFetch: <T = unknown>(
    path: string,
    init?: {
      method?: string
      body?: unknown
      format?: 'json' | 'pdf' | 'text'
      headers?: Record<string, string>
      operation?: string
    },
  ) => Promise<T>
  getToken: () => string | null
  setToken: (token: string | null) => void
}

export interface Endpoint {
  path: string | ((body: unknown) => string)
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  encode?: (body: unknown) => unknown
  decode?: (response: unknown, input?: unknown) => unknown
  format?: 'json' | 'pdf' | 'text'
  run?: (ctx: EndpointRunContext) => Promise<unknown>
}

export const operations = [
  'session',
  'login',
  'logout',
  'register',
  'verifyOtp',
  'resendOtp',
  'forgotPassword',
  'resetPassword',
  'changePassword',
  'devices',
  'links',
  'incidents',
  'incidentDetail',
  'incidentTraces',
  'agents',
  'recommendations',
  'knowledge',
  'traffic',
  'flows',
  'logs',
  'notices',
  'reports',
  'models',
  'vitals',
  'interfaces',
  'asOf',
  'incidentNote',
  'incidentStatus',
  'responseNote',
  'responseAction',
  'incidentPdf',
  'sessionSummaryPdf',
  'monitorStatus',
  'monitorControl',
  'monitorLogs',
  'pairBegin',
  'pairStatus',
  'pairRevoke',
  'remoteNodes',
  'remoteMonitor',
  'remoteDisconnect',
  'markRead',
  'markAllRead',
  'chat',
  'assistantStatus',
  'assistantConversations',
  'assistantConversation',
  'deleteAssistantConversation',
  'profile',
  'preferences',
  'getPreferences',
  'adminSettings',
  'updateAdminSettings',
  'labStatus',
  'labControl',
  'labExec',
  'labCamera',
  'labTests',
  'labLogsClear',
  'labLogsDownload',
  'replay',
  'pcap',
  'testingPresets',
  'testingRun',
] as const

export type Operation = (typeof operations)[number]

const STATUS_FROM_UI: Record<string, string> = {
  Open: 'Detected',
  Investigating: 'Investigating',
  Resolved: 'Resolved',
}

function getIncidentId(input: unknown): string {
  const b = asRecord(input)
  return encodeURIComponent(str(b?.id).replace(/^rec-/, ''))
}

export const mappings: Partial<Record<Operation, Endpoint>> = {
  session: {
    method: 'GET',
    path: '/auth/me',
    async run({ rawFetch, getToken, setToken }) {
      if (!getToken()) return null
      try {
        const [me, lab] = await Promise.all([
          rawFetch<Record<string, unknown>>('/auth/me', {
            method: 'GET',
            operation: 'session',
          }),
          rawFetch<Record<string, unknown>>('/system/lab-availability', {
            method: 'GET',
            operation: 'session',
          }).catch(() => ({ lab_enabled: false, authorized: false })),
        ])
        const email = str(me.email)
        const roleRaw = str(me.role, 'viewer').toLowerCase()
        const role =
          roleRaw === 'admin' ||
          roleRaw === 'developer' ||
          roleRaw === 'analyst' ||
          roleRaw === 'viewer'
            ? roleRaw
            : 'viewer'
        return {
          id: userIdFromEmail(email),
          name: str(me.full_name).trim() || email.split('@')[0] || 'User',
          email,
          role,
          labEnabled: Boolean(lab?.lab_enabled),
          labAuthorized: Boolean(lab?.authorized),
        }
      } catch (err) {
        if (err && typeof err === 'object' && 'status' in err && err.status === 401) {
          setToken(null)
          return null
        }
        throw err
      }
    },
  },
  login: {
    method: 'POST',
    path: '/auth/login',
    async run({ body, rawFetch, setToken }) {
      const b = asRecord(body)
      const data = await rawFetch<Record<string, unknown>>('/auth/login', {
        method: 'POST',
        body: { email: str(b?.email), password: str(b?.password) },
        operation: 'login',
      })
      const token = str(data.access_token)
      if (!token) throw new Error('Authentication succeeded without an access token.')
      setToken(token)
      return {
        authenticated: true,
        email: str(data.email),
        role: str(data.role),
        fullName: str(data.full_name),
      }
    },
  },
  logout: {
    method: 'POST',
    path: '/auth/logout',
    async run({ setToken }) {
      setToken(null)
      return null
    },
  },
  register: {
    method: 'POST',
    path: '/auth/register',
    encode(body) {
      const b = asRecord(body)
      const pw = str(b?.password)
      const fullName = str(b?.fullName).trim()
      return {
        email: str(b?.email),
        password: pw,
        confirm_password: str(b?.confirmPassword) || pw,
        role: 'analyst',
        ...(fullName ? { full_name: fullName } : {}),
      }
    },
    decode(res) {
      const r = asRecord(res)
      return {
        message: str(r?.message),
        email: str(r?.email),
        retryAfterSeconds: num(r?.cooldown_seconds, 60) ?? 60,
        expiresInMinutes: num(r?.expires_in_minutes, 10) ?? 10,
        deliveryStatus: str(r?.delivery_status),
        deliveryNote: str(r?.delivery_note),
        recoveryMode: Boolean(r?.recovery_mode),
      }
    },
  },
  verifyOtp: {
    method: 'POST',
    path: '/auth/verify-otp',
    encode(body) {
      const b = asRecord(body)
      return {
        email: str(b?.email),
        otp_code: str(b?.code || b?.otp_code),
      }
    },
    decode(res) {
      const r = asRecord(res)
      return {
        authenticated: false,
        email: str(r?.email),
        message: str(r?.message),
      }
    },
  },
  resendOtp: {
    method: 'POST',
    path: '/auth/resend-otp',
    encode(body) {
      const b = asRecord(body)
      return { email: str(b?.email) }
    },
    decode(res) {
      const r = asRecord(res)
      return {
        message: str(r?.message),
        email: str(r?.email),
        retryAfterSeconds: num(r?.cooldown_seconds, 60) ?? 60,
        deliveryStatus: str(r?.delivery_status),
        deliveryNote: str(r?.delivery_note),
      }
    },
  },
  forgotPassword: {
    method: 'POST',
    path: '/auth/forgot-password',
    encode(body) {
      const b = asRecord(body)
      return { email: str(b?.email) }
    },
    decode(res) {
      const r = asRecord(res)
      return {
        message: str(r?.message),
        retryAfterSeconds: num(r?.cooldown_seconds, 60) ?? 60,
      }
    },
  },
  resetPassword: {
    method: 'POST',
    path: '/auth/reset-password',
    encode(body) {
      const b = asRecord(body)
      return {
        email: str(b?.email),
        otp_code: str(b?.code || b?.token || b?.otp_code),
        new_password: str(b?.password || b?.new_password),
      }
    },
  },
  changePassword: {
    method: 'POST',
    path: '/auth/change-password',
    encode(body) {
      const b = asRecord(body)
      return {
        current_password: str(b?.currentPassword || b?.current_password),
        new_password: str(b?.newPassword || b?.new_password),
        confirm_password: str(b?.confirmPassword || b?.confirm_password),
      }
    },
  },
  profile: {
    method: 'PATCH',
    path: '/auth/me',
    encode(body) {
      const b = asRecord(body)
      return { full_name: str(b?.name || b?.full_name).trim() }
    },
  },
  getPreferences: {
    method: 'GET',
    path: '/user/settings',
  },
  preferences: {
    method: 'POST',
    path: '/user/settings',
    encode(body) {
      const b = asRecord(body)
      const out: Record<string, unknown> = {}
      if (typeof b?.email_alerts_critical === 'boolean')
        out.email_alerts_critical = b.email_alerts_critical
      if (typeof b?.flow_window_seconds === 'number')
        out.flow_window_seconds = b.flow_window_seconds
      if (typeof b?.risk_threshold === 'string')
        out.risk_threshold = b.risk_threshold
      if (!Object.keys(out).length) {
        out.email_alerts_critical = true
      }
      return out
    },
  },
  adminSettings: {
    method: 'GET',
    path: '/system/settings',
  },
  updateAdminSettings: {
    method: 'PATCH',
    path: '/system/settings',
    encode(body) {
      const b = asRecord(body)
      return { lab_enabled: Boolean(b?.lab_enabled) }
    },
  },
  devices: {
    method: 'GET',
    path: '/devices',
  },
  links: {
    method: 'GET',
    path: '/devices',
    decode: () => [],
  },
  incidents: {
    method: 'GET',
    path: '/incidents',
  },
  incidentDetail: {
    method: 'GET',
    path: (body) => `/incidents/${getIncidentId(body)}`,
  },
  incidentTraces: {
    method: 'GET',
    path: (body) => `/incidents/${getIncidentId(body)}/traces`,
  },
  agents: {
    method: 'GET',
    path: '/system/vitals',
    decode: () => [],
  },
  recommendations: {
    method: 'GET',
    path: '/incidents',
    decode: () => [],
  },
  knowledge: {
    method: 'GET',
    path: '/system/knowledge',
    decode(res) {
      return normalizeKnowledge(res).entries
    },
  },
  traffic: {
    method: 'GET',
    path: '/traffic/timeline?minutes=30',
    decode(res) {
      return normalizeTrafficAndFlows(res, [], []).traffic
    },
  },
  flows: {
    method: 'GET',
    path: '/traffic/timeline?minutes=30',
    decode(res) {
      return normalizeTrafficAndFlows(res, [], []).flows
    },
  },
  logs: {
    method: 'GET',
    path: '/system/logs?limit=150',
    decode: normalizeLogs,
  },
  notices: {
    method: 'GET',
    path: '/notifications?limit=50',
    decode: normalizeNotices,
  },
  reports: {
    method: 'GET',
    path: '/incidents',
    decode: () => [],
  },
  models: {
    method: 'GET',
    path: '/system/model-info',
    decode(res) {
      return normalizeModels(res, null)
    },
  },
  vitals: {
    method: 'GET',
    path: '/system/vitals',
    decode(res) {
      return normalizeVitals(res)
    },
  },
  interfaces: {
    method: 'GET',
    path: '/monitoring/interfaces',
    decode: normalizeInterfaces,
  },
  asOf: {
    method: 'GET',
    path: '/health',
    decode: () => new Date().toISOString(),
  },
  incidentNote: {
    method: 'POST',
    path: (body) => `/incidents/${getIncidentId(body)}/notes`,
    encode(body) {
      const b = asRecord(body)
      return { note: str(b?.text || b?.note) }
    },
  },
  incidentStatus: {
    method: 'PATCH',
    path: (body) => `/incidents/${getIncidentId(body)}/status`,
    encode(body) {
      const b = asRecord(body)
      const uiStatus = str(b?.status)
      return {
        status: STATUS_FROM_UI[uiStatus] ?? uiStatus,
        ...(str(b?.note) ? { note: str(b?.note) } : {}),
      }
    },
  },
  responseNote: {
    method: 'POST',
    path: (body) => `/incidents/${getIncidentId(body)}/notes`,
    encode(body) {
      const b = asRecord(body)
      return { note: str(b?.text || b?.note) }
    },
  },
  responseAction: {
    method: 'POST',
    path: (body) => `/incidents/${getIncidentId(body)}/mitigate`,
    async run({ body, rawFetch }) {
      const b = asRecord(body)
      const id = getIncidentId(body)
      const action = str(b?.action)
      if (action === 'approve') {
        return rawFetch(`/incidents/${id}/status`, {
          method: 'PATCH',
          body: { status: 'Approved', note: 'Recommendation approved by analyst.' },
          operation: 'responseAction',
        })
      }
      if (action === 'reject') {
        return rawFetch(`/incidents/${id}/status`, {
          method: 'PATCH',
          body: { status: 'Rejected', note: 'Recommendation rejected by analyst.' },
          operation: 'responseAction',
        })
      }
      if (action === 'rollback') {
        return rawFetch(`/incidents/${id}/rollback`, {
          method: 'POST',
          body: {},
          operation: 'responseAction',
        })
      }
      const me = await rawFetch<Record<string, unknown>>('/auth/me', {
        method: 'GET',
        operation: 'session',
      }).catch(() => ({ email: 'analyst' }))
      return rawFetch(`/incidents/${id}/mitigate`, {
        method: 'POST',
        body: { approved_by: str(me?.email) || 'analyst' },
        operation: 'responseAction',
      })
    },
  },
  incidentPdf: {
    method: 'GET',
    path: (body) => `/incidents/${getIncidentId(body)}/report`,
    format: 'pdf',
  },
  sessionSummaryPdf: {
    method: 'GET',
    path: '/reports/session-summary?format=pdf',
    format: 'pdf',
  },
  markRead: {
    method: 'PATCH',
    path: (body) => {
      const b = asRecord(body)
      const id = str(b?.id)
      return !id || id === 'all'
        ? '/notifications/read-all'
        : `/notifications/${encodeURIComponent(id)}/read`
    },
  },
  markAllRead: {
    method: 'PATCH',
    path: '/notifications/read-all',
  },
  monitorStatus: {
    method: 'GET',
    path: '/monitoring/status',
    decode(res) {
      const r = asRecord(res)
      const running = Boolean(r?.monitoring_active || r?.active || r?.is_capturing)
      const iface = str(r?.selected_interface).trim()
      return {
        running,
        interfaceId: iface || null,
        targetIp: str(r?.current_target_ip || r?.target_ip || r?.host_ip) || '127.0.0.1',
        packetsCaptured: num(r?.packets_captured, 0) ?? 0,
        attacksDetected: num(r?.attacks_detected, 0) ?? 0,
        captureAlive: Boolean(r?.capture_loop_alive),
      }
    },
  },
  monitorControl: {
    method: 'POST',
    path: '/monitoring/start',
    async run({ body, rawFetch }) {
      const b = asRecord(body)
      const action = str(b?.action)
      const interfaceId = str(b?.interfaceId).trim()
      const current = await rawFetch<Record<string, unknown>>('/monitoring/status', {
        method: 'GET',
        operation: 'monitorStatus',
      }).catch(() => ({} as Record<string, unknown>))
      if (action === 'stop') {
        await rawFetch('/monitoring/stop', {
          method: 'POST',
          body: { target_ip: str(b?.targetIp) || str(current?.current_target_ip) || undefined },
          operation: 'monitorControl',
        })
      } else {
        const targetIp =
          str(b?.targetIp).trim() ||
          str(current?.host_ip).trim() ||
          '127.0.0.1'
        await rawFetch('/monitoring/start', {
          method: 'POST',
          body: {
            target_ip: targetIp,
            ...(interfaceId ? { interface: interfaceId } : {}),
          },
          operation: 'monitorControl',
        })
      }
      const next = await rawFetch<Record<string, unknown>>('/monitoring/status', {
        method: 'GET',
        operation: 'monitorStatus',
      })
      return {
        running: Boolean(next?.monitoring_active || next?.active || next?.is_capturing),
        interfaceId: str(next?.selected_interface).trim() || interfaceId || null,
        targetIp: str(next?.current_target_ip || next?.target_ip || next?.host_ip) || '127.0.0.1',
      }
    },
  },
  monitorLogs: {
    method: 'GET',
    path: '/monitoring/logs',
  },
  pairBegin: {
    method: 'POST',
    path: '/devices/pairing/create',
    encode(body) {
      const b = asRecord(body)
      return {
        label: str(b?.name || b?.label).trim(),
        ...(str(b?.expectedIp).trim() ? { expected_ip: str(b?.expectedIp).trim() } : {}),
      }
    },
    decode(res) {
      const r = asRecord(res)
      const code = str(r?.pairing_code)
      const sec = num(r?.expires_in_seconds, 300) ?? 300
      return {
        challengeId: code,
        code,
        instructions:
          str(r?.instructions) ||
          `Run remote_iot_lab/agent.py with pairing code ${code} to register telemetry collector.`,
        expiresAt: ensureIsoUtc(Date.now() + sec * 1000),
      }
    },
  },
  pairStatus: {
    method: 'GET',
    path: (body) => {
      const b = asRecord(body)
      return `/devices/pairing/status/${encodeURIComponent(str(b?.challengeId))}`
    },
    decode(res) {
      const r = asRecord(res)
      const rawStatus = str(r?.status).toLowerCase()
      if (rawStatus === 'paired') {
        const nodeInfo = asRecord(r?.node_info)
        const devId = str(nodeInfo?.hostname) || str(r?.code) || 'remote-node'
        return { status: 'verified', deviceId: 'remote-' + devId }
      }
      if (rawStatus === 'revoked' || rawStatus === 'disconnected')
        return { status: 'rejected' }
      if (rawStatus === 'expired') return { status: 'expired' }
      return { status: 'pending' }
    },
  },
  pairRevoke: {
    method: 'POST',
    path: (body) => {
      const b = asRecord(body)
      return `/devices/pairing/${encodeURIComponent(str(b?.code))}/revoke`
    },
  },
  remoteNodes: {
    method: 'GET',
    path: '/devices/remote/nodes',
  },
  remoteMonitor: {
    method: 'POST',
    path: (body) => {
      const b = asRecord(body)
      return `/devices/remote/${encodeURIComponent(str(b?.target))}/monitor?enabled=${b?.enabled ? 'true' : 'false'}`
    },
  },
  remoteDisconnect: {
    method: 'POST',
    path: (body) => {
      const b = asRecord(body)
      return `/devices/remote/${encodeURIComponent(str(b?.target))}/disconnect`
    },
  },
  chat: {
    method: 'POST',
    path: '/assistant/chat',
    encode(body) {
      const b = asRecord(body)
      const hist = asArray(b?.history).map((m) => {
        const mr = asRecord(m)
        return {
          role: str(mr?.role) === 'assistant' ? 'assistant' : 'user',
          content: str(mr?.content),
        }
      })
      const incNum = num(b?.incidentId)
      return {
        message: str(b?.message),
        ...(str(b?.conversationId) ? { conversation_id: str(b?.conversationId) } : {}),
        history: hist,
        context: {
          current_page: str(b?.currentPage) || undefined,
          ...(incNum !== null ? { active_incident_id: incNum } : {}),
        },
      }
    },
    decode(res) {
      const r = asRecord(res)
      const answer = str(r?.reply) || str(r?.response)
      const usedFallback = Boolean(r?.used_fallback)
      const modelName = str(r?.model)
      const providerLabel = usedFallback
        ? 'Offline Grounded Engine · local knowledge fallback'
        : `Google Gemini${modelName ? ' · ' + modelName : ''}`
      const refs = asArray(r?.sources)
        .map((srcItem): { label: string; incidentId?: string; url?: string } | null => {
          const text = str(srcItem).trim()
          if (!text) return null
          const incMatch = text.match(/incident\s*#?(\d+)/i)
          if (incMatch) return { label: text, incidentId: incMatch[1] }
          if (/^https:\/\//i.test(text)) return { label: text, url: text }
          return null
        })
        .filter((x): x is { label: string; incidentId?: string; url?: string } => Boolean(x))
      return {
        answer,
        provider: providerLabel,
        references: refs,
        conversationId: str(r?.conversation_id) || undefined,
        usedFallback,
      }
    },
  },
  assistantStatus: {
    method: 'GET',
    path: '/assistant/provider/status',
  },
  assistantConversations: {
    method: 'GET',
    path: '/assistant/conversations?limit=20',
  },
  assistantConversation: {
    method: 'GET',
    path: (body) => `/assistant/conversations/${encodeURIComponent(str(asRecord(body)?.id))}`,
  },
  deleteAssistantConversation: {
    method: 'DELETE',
    path: (body) => `/assistant/conversations/${encodeURIComponent(str(asRecord(body)?.id))}`,
  },
  labStatus: {
    method: 'GET',
    path: '/simulation/lab/session',
    async run({ rawFetch }) {
      const [session, deviceLogs, testLogs, mon] = await Promise.all([
        rawFetch<Record<string, unknown>>('/simulation/lab/session', {
          method: 'GET',
          operation: 'labStatus',
        }),
        rawFetch<Record<string, unknown>>('/simulation/lab/logs?channel=device', {
          method: 'GET',
          operation: 'labStatus',
        }).catch(() => ({ lines: [] })),
        rawFetch<Record<string, unknown>>('/simulation/lab/logs?channel=test', {
          method: 'GET',
          operation: 'labStatus',
        }).catch(() => ({ lines: [] })),
        rawFetch<Record<string, unknown>>('/monitoring/status', {
          method: 'GET',
          operation: 'monitorStatus',
        }).catch(() => ({ monitoring_active: false } as Record<string, unknown>)),
      ])
      return {
        session,
        deviceLogs: asArray(deviceLogs?.lines),
        testLogs: asArray(testLogs?.lines),
        monitoringActive: Boolean(mon?.monitoring_active || mon?.active),
      }
    },
  },
  labControl: {
    method: 'POST',
    path: '/simulation/lab/camera/start',
    async run({ body, rawFetch }) {
      const b = asRecord(body)
      const action = str(b?.action)
      const scenario = str(b?.scenario) || 'syn_flood'
      const count = num(b?.count, 25) ?? 25
      if (action === 'startVirtual') {
        await rawFetch('/simulation/lab/camera/start', { method: 'POST', body: {}, operation: 'labControl' })
      } else if (action === 'stopVirtual') {
        await rawFetch('/simulation/lab/camera/stop', { method: 'POST', body: {}, operation: 'labControl' })
      } else if (action === 'restartVirtual') {
        await rawFetch('/simulation/lab/camera/restart', { method: 'POST', body: {}, operation: 'labControl' })
      } else if (action === 'normalTraffic') {
        await rawFetch('/simulation/lab/camera/traffic', { method: 'POST', body: { count }, operation: 'labControl' })
      } else if (action === 'startMonitoring') {
        await rawFetch('/monitoring/start', {
          method: 'POST',
          body: { target_ip: '127.0.0.1' },
          operation: 'labControl',
        })
      } else if (action === 'stopMonitoring') {
        await rawFetch('/monitoring/stop', { method: 'POST', body: {}, operation: 'labControl' })
      } else if (action === 'startTest') {
        await rawFetch('/simulation/lab/tests/start', {
          method: 'POST',
          body: { scenario, count },
          operation: 'labControl',
        })
      } else if (action === 'stopTest') {
        await rawFetch('/simulation/lab/tests/stop', { method: 'POST', body: {}, operation: 'labControl' })
      }
      const [session, deviceLogs, testLogs, mon] = await Promise.all([
        rawFetch<Record<string, unknown>>('/simulation/lab/session', { method: 'GET', operation: 'labStatus' }),
        rawFetch<Record<string, unknown>>('/simulation/lab/logs?channel=device', { method: 'GET', operation: 'labStatus' }).catch(() => ({ lines: [] })),
        rawFetch<Record<string, unknown>>('/simulation/lab/logs?channel=test', { method: 'GET', operation: 'labStatus' }).catch(() => ({ lines: [] })),
        rawFetch<Record<string, unknown>>('/monitoring/status', { method: 'GET', operation: 'monitorStatus' }).catch(() => ({ monitoring_active: false } as Record<string, unknown>)),
      ])
      return {
        session,
        deviceLogs: asArray(deviceLogs?.lines),
        testLogs: asArray(testLogs?.lines),
        monitoringActive: Boolean(mon?.monitoring_active || mon?.active),
      }
    },
  },
  labExec: {
    method: 'POST',
    path: '/simulation/lab/terminal/exec',
    encode(body) {
      const b = asRecord(body)
      return { command: str(b?.command) }
    },
  },
  labCamera: {
    method: 'GET',
    path: '/simulation/lab/camera/frame',
    format: 'text',
  },
  labTests: {
    method: 'POST',
    path: '/simulation/lab/tests/start',
  },
  labLogsClear: {
    method: 'POST',
    path: (body) => `/simulation/lab/logs/clear?channel=${encodeURIComponent(str(asRecord(body)?.channel || 'device'))}`,
  },
  labLogsDownload: {
    method: 'GET',
    path: (body) => `/simulation/lab/logs/download?channel=${encodeURIComponent(str(asRecord(body)?.channel || 'device'))}`,
    format: 'text',
  },
  replay: {
    method: 'GET',
    path: '/simulation/replay/status',
    async run({ body, rawFetch }) {
      const b = asRecord(body)
      const action = str(b?.action || 'status')
      if (action === 'start') {
        await rawFetch('/simulation/replay/start', {
          method: 'POST',
          body: {
            max_samples: num(b?.maxSamples, 40) ?? 40,
            speed_multiplier: num(b?.speed, 2.0) ?? 2.0,
          },
          operation: 'replay',
        })
      } else if (action === 'pause') {
        await rawFetch('/simulation/replay/pause', { method: 'POST', body: {}, operation: 'replay' })
      } else if (action === 'resume') {
        await rawFetch('/simulation/replay/resume', { method: 'POST', body: {}, operation: 'replay' })
      } else if (action === 'stop') {
        await rawFetch('/simulation/replay/stop', { method: 'POST', body: {}, operation: 'replay' })
      } else if (action === 'reset') {
        await rawFetch('/simulation/replay/reset', { method: 'POST', body: {}, operation: 'replay' })
      }
      const r = await rawFetch<Record<string, unknown>>('/simulation/replay/status', {
        method: 'GET',
        operation: 'replay',
      })
      const statusStr = str(r?.status, 'idle').toLowerCase()
      const total = Math.max(0, Math.round(num(r?.total_samples, 0) ?? 0))
      const completed = Math.max(
        0,
        Math.min(total, Math.round(num(r?.processed_samples, 0) ?? 0)),
      )
      const records = asArray(r?.recent_results).map((item, idx) => {
        const rr = asRecord(item)
        const predicted = str(rr?.predicted_label || rr?.prediction || 'Pending')
        const truth = str(rr?.true_label || rr?.ground_truth || 'Sample')
        const conf = num(rr?.confidence)
        return {
          id: str(rr?.sample_id) || `rep-${idx + 1}`,
          time: ensureIsoUtc(rr?.timestamp),
          source: 'CICIoT2023 replay',
          observation: `${truth}${conf !== null ? ` (${(conf * 100).toFixed(1)}% conf)` : ''}`,
          verdict: predicted,
        }
      })
      return {
        running: statusStr === 'running',
        paused: statusStr === 'paused',
        statusText: statusStr,
        completed,
        total,
        accuracyPercent: num(r?.accuracy_percent),
        detectedAttacks: num(r?.detected_attacks, 0) ?? 0,
        detectedBenign: num(r?.detected_benign, 0) ?? 0,
        confusionMatrix: asRecord(r?.confusion_matrix),
        records,
      }
    },
  },
  pcap: {
    method: 'POST',
    path: '/simulation/pcap/upload',
    encode(body) {
      if (body instanceof FormData) {
        if (!body.has('file') && body.has('capture')) {
          const next = new FormData()
          const f = body.get('capture')
          if (f) next.append('file', f)
          return next
        }
        return body
      }
      return body
    },
    decode(res) {
      const r = asRecord(res)
      const packets = Math.max(0, Math.round(num(r?.packet_count ?? r?.total_packets, 0) ?? 0))
      const flows = Math.max(0, Math.round(num(r?.flows_extracted ?? r?.total_flows, 0) ?? 0))
      const attacks = Math.max(0, Math.round(num(r?.attack_flows ?? r?.attacks_detected, 0) ?? 0))
      const benign = Math.max(0, Math.round(num(r?.benign_flows, flows - attacks) ?? 0))
      const filename = str(r?.filename) || 'capture.pcap'
      const attackTypes = asArray(r?.unique_attack_types).map((t) => str(t)).filter(Boolean)
      const incidents = asArray(r?.incidents).map((inc) => {
        const ir = asRecord(inc)
        return `#${str(ir?.id)} · ${str(ir?.attack_type)} from ${str(ir?.source_ip)} (${str(ir?.risk_label)})`
      })
      const detections = incidents.length
        ? incidents
        : attackTypes.map((t) => `Detected signature: ${t}`)
      return {
        summary: `${filename}: ${packets} packets across ${flows} extracted flows (${attacks} anomalous, ${benign} benign).`,
        packets,
        flows,
        detections,
      }
    },
  },
  testingPresets: {
    method: 'GET',
    path: '/testing/presets',
  },
  testingRun: {
    method: 'POST',
    path: '/testing/run',
  },
}

export const streams: Partial<
  Record<
    'monitorStream' | 'labStream' | 'workspaceEvents',
    { path: string; protocol: 'sse' | 'ws'; event?: string }
  >
> = {
  monitorStream: {
    path: '/events/stream',
    protocol: 'sse',
    event: 'traffic_telemetry',
  },
  workspaceEvents: {
    path: '/events/stream',
    protocol: 'sse',
    event: 'incident_created',
  },
  labStream: {
    path: '/simulation/ws/lab',
    protocol: 'ws',
  },
}

export function mutationHeaders(): Record<string, string> {
  return {}
}
