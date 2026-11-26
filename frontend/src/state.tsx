import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react'
import {
  getToken,
  mode,
  rawFetch,
  request,
  setToken,
  subscribe,
} from './api/client'
import { mappings } from './api/mappings'
import { asArray, asRecord, normalizeDevicesAndLinks, normalizeWorkspaceBundle, str } from './api/normalizers'
import { sessionSchema, workspaceSchema, type User } from './api/schema'
import type { WorkspaceData } from './data/types'
import { changePreview } from './preview/reducer'
import { message, readLocal, saveLocal } from './util'

type Persona = 'analyst' | 'developer'
type SessionContext = {
  mode: 'connected' | 'preview'
  ready: boolean
  user: User | null
  theme: 'light' | 'dark'
  setTheme: (theme: 'light' | 'dark') => void
  setPersona: (role: Persona) => void
  enterPreview: () => void
  refresh: () => Promise<void>
  logout: () => Promise<void>
}
type WorkspaceContext = {
  data: WorkspaceData
  mutate: (op: string, body: Record<string, unknown>) => Promise<void>
  reload: () => Promise<void>
}
export function canLab(user: User | null | undefined) {
  return Boolean(
    user &&
      (user.labAuthorized ||
        (user.labEnabled &&
          (user.role === 'developer' || user.role === 'admin'))),
  )
}
export function previewUser(role: User['role'] = 'analyst'): User {
  return {
    id: 'preview-' + role,
    name: role === 'developer' ? 'Sample Lab Reviewer' : 'Sample Analyst',
    email: role + '@preview.invalid',
    role,
    labEnabled: role === 'developer' || role === 'admin',
  }
}
const S = createContext<SessionContext | null>(null)
const W = createContext<WorkspaceContext | null>(null)
const validTheme = (t: unknown): t is 'light' | 'dark' =>
  t === 'light' || t === 'dark'

let cachedLanDevices: unknown[] | null = null
let cachedLanAt = 0
let inflightLanScan: Promise<unknown[] | null> | null = null
const LAN_CACHE_TTL_MS = 45_000

async function triggerBackgroundLanDiscovery(onResolved: (devices: unknown[]) => void) {
  const now = Date.now()
  if (cachedLanDevices && now - cachedLanAt < LAN_CACHE_TTL_MS) return
  if (!inflightLanScan) {
    inflightLanScan = rawFetch<unknown[]>('/devices?refresh=false', {
      method: 'GET',
      operation: 'devices',
    })
      .then((res) => {
        const list = asArray(res)
        cachedLanDevices = list
        cachedLanAt = Date.now()
        return list
      })
      .catch(() => null)
      .finally(() => {
        inflightLanScan = null
      })
  }
  const resolved = await inflightLanScan
  if (resolved) onResolved(resolved)
}

async function fetchConnectedWorkspace(): Promise<{
  data: WorkspaceData
  incidentsRaw: unknown
  remoteNodesRaw: unknown
}> {
  const [
    trustedRes,
    remoteNodesRes,
    incidentsRes,
    knowledgeRes,
    timelineRes,
    logsRes,
    noticesRes,
    modelInfoRes,
    vitalsRes,
    providerStatusRes,
    interfacesRes,
  ] = await Promise.all([
    rawFetch('/devices/trusted', { method: 'GET', operation: 'devices' }).catch((err) => {
      if (err && typeof err === 'object' && 'status' in err && err.status === 401) throw err
      return []
    }),
    rawFetch('/devices/remote/nodes', { method: 'GET', operation: 'remoteNodes' }).catch(() => []),
    rawFetch('/incidents?limit=60', { method: 'GET', operation: 'incidents' }),
    rawFetch('/system/knowledge', { method: 'GET', operation: 'knowledge' }),
    rawFetch('/traffic/timeline?minutes=30', { method: 'GET', operation: 'traffic' }).catch(() => ({
      samples: [],
      incidents: [],
    })),
    rawFetch('/system/logs?limit=150', { method: 'GET', operation: 'logs' }).catch(() => []),
    rawFetch('/notifications?limit=50', { method: 'GET', operation: 'notices' }).catch(() => []),
    rawFetch('/system/model-info', { method: 'GET', operation: 'models' }),
    rawFetch('/system/vitals', { method: 'GET', operation: 'vitals' }),
    rawFetch('/assistant/provider/status', { method: 'GET', operation: 'assistantStatus' }).catch(() => null),
    rawFetch('/monitoring/interfaces', { method: 'GET', operation: 'interfaces' }).catch(() => []),
  ])

  const incList = asArray(incidentsRes)
  const incidentDetails = new Map<string, { detail: unknown; traces: unknown }>()
  const hydrateTargets = incList.slice(0, 20)
  await Promise.all(
    hydrateTargets.map(async (item) => {
      const r = asRecord(item)
      const id = str(r?.id)
      if (!id) return
      const [detail, traces] = await Promise.all([
        rawFetch(`/incidents/${encodeURIComponent(id)}`, {
          method: 'GET',
          operation: 'incidentDetail',
        }).catch(() => null),
        rawFetch(`/incidents/${encodeURIComponent(id)}/traces`, {
          method: 'GET',
          operation: 'incidentTraces',
        }).catch(() => []),
      ])
      incidentDetails.set(id, { detail, traces })
    }),
  )

  const initialDevices =
    cachedLanDevices && cachedLanDevices.length ? cachedLanDevices : trustedRes

  const bundle = normalizeWorkspaceBundle({
    devicesRaw: initialDevices,
    remoteNodesRaw: remoteNodesRes,
    incidentsRaw: incidentsRes,
    incidentDetails,
    knowledgeRaw: knowledgeRes,
    timelineRaw: timelineRes,
    logsRaw: logsRes,
    noticesRaw: noticesRes,
    modelInfoRaw: modelInfoRes,
    vitalsRaw: vitalsRes,
    providerStatusRaw: providerStatusRes,
    interfacesRaw: interfacesRes,
  })

  const result = workspaceSchema.safeParse(bundle)
  if (!result.success) {
    throw Error(
      'Invalid workspace data at ' +
        result.error.issues[0].path.join('.') +
        ' (' +
        result.error.issues[0].message +
        '). Verify the response adapter.',
    )
  }
  return {
    data: result.data,
    incidentsRaw: incidentsRes,
    remoteNodesRaw: remoteNodesRes,
  }
}

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false)
  const [user, setUser] = useState<User | null>(null)
  const [theme, setThemeState] = useState<'light' | 'dark'>(() => {
    const saved = readLocal<unknown>('theme', 'light')
    return validTheme(saved) ? saved : 'light'
  })
  const setTheme = (next: 'light' | 'dark') => {
    setThemeState(next)
    saveLocal('theme', next)
  }
  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])
  const refresh = useCallback(async () => {
    if (mode === 'preview') {
      try {
        const value = sessionStorage.getItem('prism:preview-role')
        setUser(
          value === 'analyst' || value === 'developer'
            ? previewUser(value)
            : null,
        )
      } catch {
        setUser(null)
      }
      setReady(true)
      return
    }
    try {
      if (!getToken()) {
        setUser(null)
        return
      }
      const next = mappings.session ? await request('session') : null
      const parsed = sessionSchema.safeParse(next)
      setUser(parsed.success ? parsed.data : null)
    } catch {
      setUser(null)
    } finally {
      setReady(true)
    }
  }, [])
  useEffect(() => {
    void refresh()
  }, [refresh])
  useEffect(() => {
    const ended = () => setUser(null)
    window.addEventListener('prism-session-ended', ended)
    return () => window.removeEventListener('prism-session-ended', ended)
  }, [])
  const setPersona = (role: Persona) => {
    if (mode !== 'preview') return
    try {
      sessionStorage.setItem('prism:preview-role', role)
    } catch {
      /* ignore restricted storage */
    }
    setUser(previewUser(role))
    setReady(true)
  }
  const enterPreview = () => {
    if (mode !== 'preview') return
    setPersona('analyst')
  }
  const logout = async () => {
    if (mode === 'connected') {
      if (mappings.logout) await request('logout').catch(() => {})
      else setToken(null)
    } else sessionStorage.removeItem('prism:preview-role')
    setUser(null)
  }
  return (
    <S.Provider
      value={{
        mode,
        ready,
        user,
        theme,
        setTheme,
        setPersona,
        enterPreview,
        refresh,
        logout,
      }}
    >
      {children}
    </S.Provider>
  )
}
export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const { user } = useSession()
  const [data, setData] = useState<WorkspaceData | null>(null)
  const [error, e] = useState('')
  const sequence = useRef(0)
  const load = useCallback(async () => {
    const ticket = ++sequence.current
    e('')
    try {
      let next: WorkspaceData
      let connectedBundle:
        | { data: WorkspaceData; incidentsRaw: unknown; remoteNodesRaw: unknown }
        | null = null
      if (mode === 'preview') {
        const { sample } = await import('./data/sample')
        const stored = workspaceSchema.safeParse(readLocal('dataset-v1', null))
        next = stored.success ? stored.data : sample
      } else {
        connectedBundle = await fetchConnectedWorkspace()
        next = connectedBundle.data
      }
      if (ticket === sequence.current) {
        setData(next)
        if (connectedBundle) {
          const { incidentsRaw, remoteNodesRaw } = connectedBundle
          void triggerBackgroundLanDiscovery((discovered) => {
            if (ticket !== sequence.current || !discovered.length) return
            setData((prev) => {
              if (!prev) return prev
              const merged = normalizeDevicesAndLinks(
                discovered,
                remoteNodesRaw,
                incidentsRaw,
                prev.asOf,
              )
              return { ...prev, devices: merged.devices, links: merged.links }
            })
          })
        }
      }
    } catch (err) {
      if (ticket === sequence.current) e(message(err))
      throw err
    }
  }, [])
  useEffect(() => {
    void load().catch(() => {})
    return () => {
      sequence.current++
    }
  }, [load])
  useEffect(() => {
    if (mode === 'preview') {
      const sync = (event: StorageEvent) => {
        if (event.key === 'prism:dataset-v1') void load().catch(() => {})
      }
      window.addEventListener('storage', sync)
      return () => window.removeEventListener('storage', sync)
    }
    let debounceTimer: ReturnType<typeof setTimeout> | undefined
    const detach = subscribe(
      'workspaceEvents',
      (evt) => {
        const er = asRecord(evt)
        const eventType = str(er?.eventType)
        if (
          [
            'incident_created',
            'incident_updated',
            'mitigation_applied',
            'mitigation_rolled_back',
            'pcap_analysis_complete',
          ].includes(eventType)
        ) {
          clearTimeout(debounceTimer)
          debounceTimer = setTimeout(() => void load().catch(() => {}), 450)
        }
      },
      () => {},
    )
    return () => {
      clearTimeout(debounceTimer)
      detach()
    }
  }, [load])
  async function mutate(op: string, body: Record<string, unknown>) {
    if (mode === 'connected') {
      await request(op, body)
      await load()
      return
    }
    if (!data || !user) throw Error('Session unavailable.')
    const update = () => {
      const current = workspaceSchema.safeParse(readLocal('dataset-v1', null))
      const next = changePreview(
        current.success ? current.data : data,
        op,
        body,
        user.name,
      )
      saveLocal('dataset-v1', next)
      setData(next)
    }
    if (navigator.locks)
      await navigator.locks.request('prism:sample-change', update)
    else update()
  }
  if (error)
    return (
      <main className="statuspage">
        <h1>Workspace unavailable</h1>
        <p role="alert">{error}</p>
        <button
          className="btn primary"
          onClick={() => void load().catch(() => {})}
        >
          Retry connection
        </button>
        <a href="/">Public homepage</a>
      </main>
    )
  if (!data)
    return (
      <div role="status" className="loader">
        Loading workspace…
      </div>
    )
  return (
    <W.Provider value={{ data, mutate, reload: load }}>{children}</W.Provider>
  )
}
export function useSession() {
  const ctx = useContext(S)
  if (!ctx) throw Error('SessionProvider required.')
  return ctx
}
export function useWorkspace() {
  const ctx = useContext(W)
  if (!ctx) throw Error('WorkspaceProvider required.')
  return ctx
}
