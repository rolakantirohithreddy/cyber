import { mappings, mutationHeaders, streams, type Operation } from './mappings'
import { ensureIsoUtc } from './normalizers'

const TOKEN_STORAGE_KEY = 'kronos:access-token'
let memoryToken: string | null = null

export function parseMode(value: string | undefined): 'connected' | 'preview' {
  if (!value || value === 'connected') return 'connected'
  if (value === 'preview') {
    const isTest =
      import.meta.env.VITEST ||
      (typeof process !== 'undefined' && process.env?.VITEST === 'true')
    if (import.meta.env.PROD && !isTest) return 'connected'
    return 'preview'
  }
  throw new Error('Set VITE_WORKSPACE_MODE to connected or preview.')
}

export const mode = parseMode(import.meta.env.VITE_WORKSPACE_MODE)

export function getToken(): string | null {
  try {
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem(TOKEN_STORAGE_KEY) || memoryToken
    }
  } catch {
    /* ignore restricted storage */
  }
  return memoryToken
}

export function setToken(token: string | null): void {
  memoryToken = token
  try {
    if (typeof localStorage !== 'undefined') {
      if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token)
      else localStorage.removeItem(TOKEN_STORAGE_KEY)
    }
  } catch {
    /* ignore restricted storage */
  }
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status = 0,
    public code = 'REQUEST_FAILED',
    public retryAfterSeconds?: number,
  ) {
    super(message)
  }
}

export function resolvePath(path: string): URL {
  const rawBase =
    import.meta.env.VITE_API_BASE_URL ||
    (typeof location !== 'undefined' ? location.origin : 'http://127.0.0.1:8000')
  const originFallback =
    typeof location !== 'undefined' ? location.origin : 'http://127.0.0.1:8000'
  const base = rawBase.startsWith('/')
    ? new URL(rawBase, originFallback)
    : new URL(rawBase)
  if (
    !['http:', 'https:'].includes(base.protocol) ||
    base.username ||
    base.password
  )
    throw new ApiError('Invalid API base URL.')
  const url = new URL(
    base.pathname.replace(/\/$/, '') + '/' + path.replace(/^\/+/, ''),
    base.origin,
  )
  if (url.origin !== base.origin) throw new ApiError('API origin mismatch.')
  return url
}

function extractErrorMessage(details: Record<string, unknown>, status: number): string {
  if (typeof details.detail === 'string' && details.detail.trim()) {
    return details.detail
  }
  if (Array.isArray(details.detail) && details.detail.length) {
    const msgs = details.detail
      .map((item) =>
        item && typeof item === 'object' && 'msg' in item
          ? String((item as { msg: unknown }).msg)
          : typeof item === 'string'
            ? item
            : '',
      )
      .filter(Boolean)
    if (msgs.length) return msgs.join('; ')
  }
  if (typeof details.message === 'string' && details.message.trim()) {
    return details.message
  }
  return 'Backend request failed (' + status + ').'
}

export async function rawFetch<T = unknown>(
  path: string,
  init: {
    method?: string
    body?: unknown
    format?: 'json' | 'pdf' | 'text'
    headers?: Record<string, string>
    operation?: string
  } = {},
): Promise<T> {
  const method = init.method ?? 'GET'
  const url = resolvePath(path)
  const payload = init.body
  const send = method !== 'GET' && payload !== undefined
  if (method === 'GET' && payload && typeof payload === 'object') {
    for (const [key, value] of Object.entries(payload)) {
      if (value != null) url.searchParams.set(key, String(value))
    }
  }
  const token = getToken()
  let response: Response
  try {
    response = await fetch(url, {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: {
        Accept:
          init.format === 'pdf'
            ? 'application/pdf'
            : init.format === 'text'
              ? 'text/plain,image/svg+xml,*/*'
              : 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
        ...(method !== 'GET' ? mutationHeaders() : {}),
        ...(send && !(payload instanceof FormData)
          ? { 'Content-Type': 'application/json' }
          : {}),
        ...(init.headers ?? {}),
      },
      body: send
        ? payload instanceof FormData
          ? payload
          : JSON.stringify(payload)
        : undefined,
      signal: AbortSignal.timeout(25000),
    })
  } catch {
    throw new ApiError(
      'The backend could not be reached. Check its address and connection.',
    )
  }
  if (!response.ok) {
    const details = (await response.json().catch(() => ({}))) as Record<string, unknown>
    const op = init.operation ?? ''
    if (
      response.status === 401 &&
      ![
        'login',
        'session',
        'verifyOtp',
        'resetPassword',
        'register',
        'resendOtp',
        'forgotPassword',
      ].includes(op)
    ) {
      setToken(null)
      if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
        window.dispatchEvent(new Event('prism-session-ended'))
      }
    }
    const retryHeader = response.headers?.get?.('retry-after')
    const retryAfter =
      retryHeader && Number.isFinite(Number(retryHeader))
        ? Number(retryHeader)
        : typeof details.cooldown_seconds === 'number'
          ? details.cooldown_seconds
          : undefined
    throw new ApiError(
      extractErrorMessage(details, response.status),
      response.status,
      typeof details.code === 'string' ? details.code : undefined,
      retryAfter,
    )
  }
  if (init.format === 'pdf') {
    if (!response.headers.get('content-type')?.includes('application/pdf'))
      throw new ApiError('The server did not return a PDF.')
    return (await response.blob()) as T
  }
  if (init.format === 'text') {
    return (await response.text()) as T
  }
  let value: unknown = null
  if (response.status !== 204) {
    const raw = await response.text()
    if (raw) {
      try {
        value = JSON.parse(raw)
      } catch {
        throw new ApiError('The server returned invalid JSON.')
      }
    }
  }
  return value as T
}

export async function request<T = unknown>(
  operation: string,
  body?: unknown,
): Promise<T> {
  if (mode !== 'connected')
    throw new ApiError(
      'Backend requests are disabled in the preview workspace.',
      0,
      'PREVIEW_ONLY',
    )
  const mapping = mappings[operation as Operation]
  if (!mapping)
    throw new ApiError(
      'Backend mapping required for ' +
        operation +
        '. See docs/API_CONTRACT.md.',
      0,
      'UNMAPPED',
    )
  if (mapping.run) {
    return (await mapping.run({
      body,
      rawFetch,
      getToken,
      setToken,
    })) as T
  }
  const resolvedPath =
    typeof mapping.path === 'function' ? mapping.path(body) : mapping.path
  const payload = mapping.encode ? mapping.encode(body) : body
  const value = await rawFetch(resolvedPath, {
    method: mapping.method,
    body: payload,
    format: mapping.format,
    operation,
  })
  return (mapping.decode ? mapping.decode(value, body) : value) as T
}

const SSE_EVENTS = [
  'system',
  'heartbeat',
  'traffic_telemetry',
  'incident_created',
  'incident_updated',
  'mitigation_applied',
  'mitigation_rolled_back',
  'lab_status',
  'replay_progress',
  'replay_status',
  'pcap_analysis_complete',
]

export function subscribe(
  key: 'monitorStream' | 'labStream' | 'workspaceEvents',
  onData: (value: unknown) => void,
  onStatus: (status: string) => void,
  options?: { channel?: 'device' | 'test' },
) {
  const s = streams[key]
  if (mode !== 'connected' || !s) {
    onStatus('Stream mapping unavailable')
    return () => {}
  }
  let closed = false,
    attempt = 0,
    detach = () => {},
    timer: ReturnType<typeof setTimeout>
  const open = () => {
    if (closed) return
    const url = resolvePath(s.path)
    const token = getToken()
    if (token) url.searchParams.set('token', token)
    if (options?.channel) url.searchParams.set('channel', options.channel)
    onStatus(attempt ? 'Reconnecting' : 'Connecting')
    const retry = () => {
      detach()
      if (!closed) {
        onStatus('Disconnected')
        timer = setTimeout(
          open,
          Math.min(30000, 1000 * 2 ** Math.min(attempt++, 5)),
        )
      }
    }
    const ready = () => {
      attempt = 0
      onStatus('Connected')
    }
    if (s.protocol === 'sse') {
      const source = new EventSource(url.toString())
      const receiveEvent = (eventType: string) => (event: MessageEvent) => {
        try {
          const parsed = JSON.parse(event.data) as Record<string, unknown>
          if (key === 'monitorStream') {
            if (eventType === 'traffic_telemetry') {
              const payload =
                (parsed.data && typeof parsed.data === 'object'
                  ? (parsed.data as Record<string, unknown>)
                  : parsed)
              const rate = Number(payload.packet_rate ?? payload.packets ?? 1) || 1
              const srcIp = String(payload.source_ip ?? payload.src ?? '127.0.0.1')
              onData({
                type: 'flow',
                flow: {
                  id: 'sse-' + String(payload.id ?? Date.now()),
                  time: ensureIsoUtc(payload.timestamp ?? Date.now()),
                  deviceId: srcIp === '127.0.0.1' ? 'iot-cam-01' : 'obs-' + srcIp,
                  src: srcIp,
                  dst: String(payload.destination_ip ?? '127.0.0.1'),
                  protocol:
                    payload.prediction && String(payload.prediction) !== 'Benign'
                      ? 'TCP/Alert'
                      : 'TCP',
                  packets: Math.max(1, Math.round(rate)),
                  bytes: Math.max(64, Math.round(rate * 128)),
                  source: srcIp === '127.0.0.1' ? 'Virtual device' : 'Live monitoring',
                  incidentId: null,
                },
              })
              return
            }
            if (eventType === 'system' && typeof parsed.monitoring_active === 'boolean') {
              onData({
                type: 'state',
                running: Boolean(parsed.monitoring_active),
                interfaceId:
                  typeof parsed.selected_interface === 'string' &&
                  parsed.selected_interface
                    ? parsed.selected_interface
                    : null,
              })
              return
            }
            return
          }
          onData({ eventType, data: parsed })
        } catch {
          onStatus('Invalid stream message')
        }
      }
      const handlers = SSE_EVENTS.map((name) => {
        const fn = receiveEvent(name)
        source.addEventListener(name, fn as EventListener)
        return [name, fn] as const
      })
      const msgHandler = receiveEvent(s.event || 'message')
      source.onmessage = msgHandler
      source.onopen = ready
      source.onerror = retry
      detach = () => {
        source.onopen = null
        source.onerror = null
        source.onmessage = null
        handlers.forEach(([name, fn]) =>
          source.removeEventListener(name, fn as EventListener),
        )
        source.close()
      }
    } else {
      url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
      const ws = new WebSocket(url.toString())
      ws.onmessage = (event: MessageEvent) => {
        if (typeof event.data === 'string') {
          if (!event.data.trim()) return
          onData({ channel: options?.channel ?? 'device', line: event.data })
        }
      }
      ws.onopen = ready
      ws.onclose = retry
      detach = () => {
        ws.onmessage = null
        ws.onopen = null
        ws.onclose = null
        ws.close()
      }
    }
  }
  open()
  return () => {
    closed = true
    clearTimeout(timer)
    detach()
  }
}
