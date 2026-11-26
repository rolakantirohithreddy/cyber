import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import {
  Activity,
  Box,
  Camera,
  Check,
  CircuitBoard,
  Download,
  FileSearch,
  FlaskConical,
  Layers3,
  Pause,
  Play,
  Radio,
  RefreshCw,
  RotateCcw,
  ScanLine,
  ShieldCheck,
  Square,
  Terminal,
  Trash2,
  Upload,
} from 'lucide-react'
import { request, subscribe } from '../api/client'
import { asArray, asRecord, ensureIsoUtc, num, str } from '../api/normalizers'
import { useSession } from '../state'
import './lab.css'

type Action =
  | 'startVirtual'
  | 'stopVirtual'
  | 'restartVirtual'
  | 'normalTraffic'
  | 'startMonitoring'
  | 'stopMonitoring'
  | 'startTest'
  | 'stopTest'
type Channel = 'device' | 'test'
type Line = {
  id: string
  channel: Channel
  time: string
  text: string
  prediction?: string
}
type LiveDetection = {
  id: string
  time: string
  attack: string
  sourceIp: string
  riskLabel: string
  incidentId?: string
}
type Snapshot = {
  revision: number
  virtual: boolean
  monitoring: boolean
  test: boolean
  approvedScenario: string | null
  allowedScenarios: string[]
  allowedCommands: string[]
  endpointAddress: string
  counters: Record<string, number>
  detections: LiveDetection[]
  lines: Line[]
}
type ReplayRow = {
  id: string
  time: string
  source: string
  observation: string
  verdict: string
}
type ReplayState = {
  running: boolean
  paused?: boolean
  statusText?: string
  completed: number
  total: number
  accuracyPercent?: number | null
  detectedAttacks?: number
  detectedBenign?: number
  confusionMatrix?: Record<string, unknown> | null
  records: ReplayRow[]
}
type CaptureResult = {
  summary: string
  packets: number
  flows: number
  detections: string[]
}

function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object'
}
function validText(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 4000
}
function count(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}
function validTime(value: unknown): value is string {
  return validText(value) && Number.isFinite(Date.parse(value))
}

function toLine(
  item: unknown,
  channel: Channel,
  idx: number,
  fallbackIso: string,
): Line | null {
  if (typeof item === 'string') {
    const clean = item.trim()
    if (!clean) return null
    return {
      id: `${channel}-${idx}-${clean.slice(0, 16)}`,
      channel,
      time: fallbackIso,
      text: clean.slice(0, 4000),
    }
  }
  const r = asRecord(item)
  if (!r) return null
  const text = str(r.text || r.line || r.message).trim()
  if (!text) return null
  return {
    id: str(r.id) || `${channel}-${idx}`,
    channel,
    time: ensureIsoUtc(r.time || r.timestamp),
    text: text.slice(0, 4000),
    ...(str(r.prediction) ? { prediction: str(r.prediction) } : {}),
  }
}

function buildBackendSnapshot(raw: unknown, revision: number): Snapshot {
  const root = asRecord(raw)
  const sess = asRecord(root?.session) ?? root
  if (!sess) throw new Error('The laboratory returned an unreadable status.')
  const devProc = asRecord(sess.device_process)
  const testProc = asRecord(sess.test_process)
  const devStatus = str(devProc?.status).toLowerCase()
  const testStatus = str(testProc?.status).toLowerCase()
  const virtual = devStatus === 'running'
  const test = testStatus === 'running'
  const monitoring = Boolean(root?.monitoringActive)

  const scenarios = asArray(sess.allowed_scenarios)
    .map((s) => str(s))
    .filter(Boolean)
  const commands = asArray(sess.allowed_commands)
    .map((c) => {
      const rec = asRecord(c)
      return rec ? str(rec.command) : str(c)
    })
    .filter(Boolean)
  const endpoints = asArray(sess.endpoints)
  const firstEp = asRecord(endpoints[0])
  const endpointAddress = str(firstEp?.bind_address || firstEp?.url || '127.0.0.1:18081')

  const countersObj = asRecord(sess.counters)
  const counters: Record<string, number> = {}
  if (countersObj) {
    for (const [k, v] of Object.entries(countersObj)) {
      const n = num(v)
      if (n !== null) counters[k] = n
    }
  }

  const nowIso = new Date().toISOString()
  const devLines = asArray(root?.deviceLogs)
    .map((x, idx) => toLine(x, 'device', idx, nowIso))
    .filter((x): x is Line => Boolean(x))
  const testLines = asArray(root?.testLogs)
    .map((x, idx) => toLine(x, 'test', idx, nowIso))
    .filter((x): x is Line => Boolean(x))

  const detections: LiveDetection[] = asArray(sess.live_detections).map((d, idx) => {
    const dr = asRecord(d)
    const incId = dr?.incident_id != null ? str(dr.incident_id) : undefined
    return {
      id: str(dr?.id || incId || `det-${idx}`),
      time: ensureIsoUtc(dr?.timestamp || dr?.time),
      attack: str(dr?.attack_type || dr?.prediction || 'Observation'),
      sourceIp: str(dr?.source_ip || '127.0.0.1'),
      riskLabel: str(dr?.risk_label || 'Info'),
      incidentId: incId,
    }
  })

  return {
    revision,
    virtual,
    monitoring,
    test,
    approvedScenario:
      str(testProc?.scenario) || scenarios[0] || 'syn_flood',
    allowedScenarios: scenarios.length ? scenarios : ['syn_flood'],
    allowedCommands: commands,
    endpointAddress,
    counters,
    detections,
    lines: [...devLines, ...testLines].slice(-250),
  }
}

function readReplay(value: unknown): ReplayState {
  if (
    !isObject(value) ||
    typeof value.running !== 'boolean' ||
    !count(value.completed) ||
    !count(value.total) ||
    value.completed > value.total ||
    !Array.isArray(value.records) ||
    !value.records.every(
      (row) =>
        isObject(row) &&
        validText(row.id) &&
        validTime(row.time) &&
        validText(row.source) &&
        validText(row.observation) &&
        validText(row.verdict),
    )
  ) {
    throw new Error('The replay returned an unreadable status.')
  }
  return value as ReplayState
}

function readCapture(value: unknown): CaptureResult {
  if (
    !isObject(value) ||
    !validText(value.summary) ||
    !count(value.packets) ||
    !count(value.flows) ||
    !Array.isArray(value.detections) ||
    !value.detections.every(validText)
  ) {
    throw new Error('The analysis service returned an unreadable result.')
  }
  return value as CaptureResult
}

function timeOf(iso: string) {
  return new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    timeZone: 'UTC',
  }).format(new Date(iso))
}

function message(e: unknown) {
  return e instanceof Error ? e.message : 'The request could not be completed.'
}

function download(name: string, content: string) {
  const url = URL.createObjectURL(
    new Blob([content], { type: 'text/plain;charset=utf-8' }),
  )
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const sampleStart = Date.UTC(2026, 10, 25, 8, 30)
const sampleTime = (index: number) =>
  new Date(sampleStart + index * 2000).toISOString()

const idle: Snapshot = {
  revision: 0,
  virtual: false,
  monitoring: false,
  test: false,
  approvedScenario: 'Recorded sensor heartbeat',
  allowedScenarios: ['Recorded sensor heartbeat'],
  allowedCommands: [],
  endpointAddress: '127.0.0.1:18081',
  counters: {},
  detections: [],
  lines: [
    {
      id: 'boot',
      channel: 'device',
      time: sampleTime(0),
      text: 'Sample sensor fixture loaded.',
    },
    {
      id: 'scenario',
      channel: 'test',
      time: sampleTime(1),
      text: 'Recorded heartbeat check available.',
    },
  ],
}

const actionText: Record<Action, string> = {
  startVirtual: 'Sample sensor moved to the ready state.',
  stopVirtual: 'Sample sensor, observer and check returned to idle.',
  restartVirtual: 'Sample sensor restarted.',
  normalTraffic: 'Sample benign traffic emitted.',
  startMonitoring: 'Sample observation channel opened.',
  stopMonitoring: 'Sample observation channel and check paused.',
  startTest:
    'Recorded heartbeat reviewed. The expected interval matches the fixture.',
  stopTest: 'Sample check closed.',
}

function applySample(state: Snapshot, action: Action): Snapshot {
  const next = { ...state, revision: state.revision + 1 }
  if (action === 'startVirtual' || action === 'restartVirtual') next.virtual = true
  if (action === 'stopVirtual')
    next.virtual = next.monitoring = next.test = false
  if (action === 'startMonitoring') next.monitoring = true
  if (action === 'stopMonitoring') next.monitoring = next.test = false
  if (action === 'startTest') next.test = true
  if (action === 'stopTest') next.test = false
  next.lines = [
    ...state.lines,
    {
      id: action + '-' + next.revision,
      channel:
        action === 'startTest' || action === 'stopTest' ? 'test' : 'device',
      time: sampleTime(next.revision + 1),
      text: actionText[action],
    },
  ]
  return next
}

const pages = [
  {
    slug: 'lab',
    title: 'Virtual IoT lab',
    description:
      'Operate the sandboxed IP camera (iot-cam-01), execute allowlisted tests and inspect live detections.',
    icon: FlaskConical,
    color: 'violet',
  },
  {
    slug: 'replay',
    title: 'Dataset replay',
    description: 'Step through CICIoT2023 test observations with accuracy and confusion metrics.',
    icon: Layers3,
    color: 'mint',
  },
  {
    slug: 'pcap',
    title: 'Capture review',
    description: 'Upload .pcap or .pcapng files for backend flow extraction and threat detection.',
    icon: FileSearch,
    color: 'peach',
  },
] as const

function Frame({ tab, preview }: { tab: string; preview: boolean }) {
  const titles: Record<string, string> = {
    home: 'Developer tools',
    lab: 'Virtual IoT lab',
    replay: 'Dataset replay',
    pcap: 'Capture review',
  }
  return (
    <>
      <div className="lab-heading">
        <div>
          <div className="lab-kicker">
            <CircuitBoard size={15} /> Developer tools
          </div>
          <h1>{titles[tab] ?? 'Developer tools'}</h1>
        </div>
        <span className="lab-scope">
          <span />
          {preview ? 'Preview workspace' : 'Connected workspace'}
        </span>
      </div>
      <nav className="lab-nav" aria-label="Developer tools">
        <NavLink end to="/app/developer">
          Overview
        </NavLink>
        {pages.map(({ slug, title }) => (
          <NavLink key={slug} to={'/app/developer/' + slug}>
            {title}
          </NavLink>
        ))}
      </nav>
    </>
  )
}

const SCENARIO_CMD: Record<string, string> = {
  ddos_syn: 'kronos-lab replay ddos',
  syn_flood: 'kronos-lab replay ddos',
  ddos: 'kronos-lab replay ddos',
  udp_flood: 'kronos-lab replay udp-flood',
  mirai: 'kronos-lab replay mirai',
  mirai_botnet: 'kronos-lab replay mirai',
  recon: 'kronos-lab replay recon',
  port_scan: 'kronos-lab replay recon',
  benign_camera: 'kronos-lab baseline camera',
}
function scenarioCommand(sc: string): string {
  return SCENARIO_CMD[sc.toLowerCase()] ?? 'kronos-lab replay ddos'
}

function Laboratory({ preview }: { preview: boolean }) {
  const [state, setState] = useState<Snapshot | null>(preview ? idle : null)
  const [scenario, setScenario] = useState('syn_flood')
  const [command, setCommand] = useState('kronos-lab status')
  const [camSvg, setCamSvg] = useState('')
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const [retry, setRetry] = useState(0)
  const revRef = useRef(1)
  const mounted = useRef(false)
  const submitting = useRef(false)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const fetchFrame = useCallback(async () => {
    if (preview) return
    try {
      const svg = await request<string>('labCamera')
      if (mounted.current && typeof svg === 'string' && svg.includes('<svg')) {
        setCamSvg(svg)
      }
    } catch {
      /* camera stopped or frame unavailable */
    }
  }, [preview])

  useEffect(() => {
    if (preview) return
    let active = true
    const appendLine = (channel: Channel, lineText: string) => {
      if (!active || !lineText.trim()) return
      setState((prev) => {
        if (!prev) return prev
        const nextLine: Line = {
          id: `${channel}-ws-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          channel,
          time: new Date().toISOString(),
          text: lineText.trim().slice(0, 4000),
        }
        return {
          ...prev,
          revision: prev.revision + 1,
          lines: [...prev.lines, nextLine].slice(-250),
        }
      })
    }

    setState(null)
    setError('')
    let closeDevice = () => {}
    let closeTest = () => {}
    void request<unknown>('labStatus')
      .then((raw) => {
        if (!active) return
        const snap = buildBackendSnapshot(raw, revRef.current++)
        setState(snap)
        if (snap.approvedScenario) {
          setScenario(snap.approvedScenario)
          setCommand(scenarioCommand(snap.approvedScenario))
        }
        if (snap.virtual) void fetchFrame()
        closeDevice = subscribe(
          'labStream',
          (evt) => {
            const r = asRecord(evt)
            if (r?.line) appendLine('device', str(r.line))
          },
          (s) => {
            if (active) setStatus(s)
          },
          { channel: 'device' },
        )
        closeTest = subscribe(
          'labStream',
          (evt) => {
            const r = asRecord(evt)
            if (r?.line) appendLine('test', str(r.line))
          },
          () => {},
          { channel: 'test' },
        )
      })
      .catch((e) => {
        if (active) setError(message(e))
      })

    return () => {
      active = false
      closeDevice()
      closeTest()
    }
  }, [preview, retry, fetchFrame])

  useEffect(() => {
    if (preview || !state?.virtual) return
    const timer = window.setInterval(() => {
      void fetchFrame()
    }, 3500)
    return () => window.clearInterval(timer)
  }, [preview, state?.virtual, fetchFrame])

  async function control(action: Action) {
    if (!state || submitting.current) return
    setError('')
    if (preview) {
      setState(applySample(state, action))
      return
    }
    submitting.current = true
    setBusy(true)
    try {
      const raw = await request<unknown>('labControl', {
        action,
        ...(action === 'startTest' ? { scenario } : {}),
      })
      const snapshot = buildBackendSnapshot(raw, revRef.current++)
      if (mounted.current) {
        setState(snapshot)
        if (snapshot.virtual) void fetchFrame()
        else setCamSvg('')
      }
    } catch (e) {
      if (mounted.current) setError(message(e))
    } finally {
      submitting.current = false
      if (mounted.current) setBusy(false)
    }
  }

  async function execCommand(e: FormEvent, override?: string) {
    e.preventDefault()
    const cmd = (override ?? command).trim()
    if (!cmd || submitting.current || preview) return
    submitting.current = true
    setBusy(true)
    setError('')
    try {
      await request('labExec', { command: cmd })
      const raw = await request<unknown>('labStatus')
      if (mounted.current) {
        const snapshot = buildBackendSnapshot(raw, revRef.current++)
        setState(snapshot)
        if (snapshot.virtual) void fetchFrame()
      }
    } catch (err) {
      if (mounted.current) setError(message(err))
    } finally {
      submitting.current = false
      if (mounted.current) setBusy(false)
    }
  }

  async function clearChannel(channel: Channel) {
    if (preview || !state) return
    try {
      await request('labLogsClear', { channel })
      setState((prev) =>
        prev
          ? {
              ...prev,
              lines: prev.lines.filter((l) => l.channel !== channel),
            }
          : prev,
      )
    } catch (err) {
      setError(message(err))
    }
  }

  return (
    <>
      <div className="lab-banner">
        <div>
          <span className="lab-cap">
            <Radio size={15} />{' '}
            {preview ? 'Local simulation' : 'Virtual IP camera laboratory'}
          </span>
          <h2>Virtual IP camera workbench (iot-cam-01)</h2>
          <p>
            Operate the single Python-managed virtual IP camera, send baseline HTTP flows, run allowlisted tests via kronos-lab commands and observe live ML detections.
          </p>
        </div>
        <div className="lab-path-art" aria-hidden="true">
          <Box />
          <i />
          <ScanLine />
          <i />
          <ShieldCheck />
        </div>
      </div>

      {error && (
        <div className="lab-error" role="alert">
          {error}{' '}
          <button type="button" onClick={() => setRetry((r) => r + 1)}>
            Reload status
          </button>
        </div>
      )}
      {!state && !error && (
        <p role="status" className="lab-panel">
          Loading laboratory status…
        </p>
      )}
      {state && (
        <>
          <div className="lab-equipment">
            <div>
              <Camera />
              <div>
                <small>Camera (iot-cam-01)</small>
                <strong>{state.virtual ? 'Running' : 'Stopped'}</strong>
              </div>
            </div>
            <div>
              <Activity />
              <div>
                <small>Monitoring (127.0.0.1)</small>
                <strong>{state.monitoring ? 'Observing' : 'Stopped'}</strong>
              </div>
            </div>
            <div>
              <ShieldCheck />
              <div>
                <small>Security test runner</small>
                <strong>{state.test ? 'Active' : 'Idle'}</strong>
              </div>
            </div>
          </div>

          {!preview && (
            <div className="lab-cam-box">
              <div className="lab-cam-feed">
                {state.virtual && camSvg ? (
                  <img
                    src={'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(camSvg)}
                    alt="Live virtual IP camera SVG telemetry frame"
                  />
                ) : (
                  <span>{state.virtual ? 'Rendering camera frame…' : 'Camera stopped'}</span>
                )}
              </div>
              <div className="lab-cam-meta">
                <strong>iot-cam-01 · {state.endpointAddress}</strong>
                <p>
                  Local HTTP/RTSP/ONVIF sandboxed camera process emitting live frames and benign baseline packets.
                </p>
                <div className="lab-cam-stats">
                  <div>
                    <small>Normal bursts</small>
                    <strong>{state.counters.normal_traffic_sent ?? 0}</strong>
                  </div>
                  <div>
                    <small>Snapshots</small>
                    <strong>{state.counters.frames_served ?? state.counters.snapshots ?? 0}</strong>
                  </div>
                  <div>
                    <small>Detections</small>
                    <strong>{state.detections.length}</strong>
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="lab-run-actions">
            <button
              className="lab-primary"
              disabled={busy}
              onClick={() =>
                void control(state.virtual ? 'stopVirtual' : 'startVirtual')
              }
            >
              {state.virtual ? <Square size={15} /> : <Play size={15} />}{' '}
              {state.virtual ? 'Stop Camera' : 'Start Camera'}
            </button>
            {!preview && (
              <>
                <button
                  disabled={busy}
                  onClick={() => void control('restartVirtual')}
                >
                  <RefreshCw size={15} />
                  Restart Camera
                </button>
                <button
                  disabled={busy || !state.virtual}
                  onClick={() => void control('normalTraffic')}
                >
                  <Activity size={15} />
                  Normal Traffic
                </button>
              </>
            )}
            <button
              disabled={busy}
              onClick={() =>
                void control(
                  state.monitoring ? 'stopMonitoring' : 'startMonitoring',
                )
              }
            >
              <Radio size={15} />
              {state.monitoring ? 'Stop Monitoring' : 'Start Monitoring'}
            </button>
            <button
              disabled={busy || !state.virtual}
              onClick={() =>
                void control(state.test ? 'stopTest' : 'startTest')
              }
            >
              <ShieldCheck size={15} />
              {state.test ? 'Stop Test' : 'Run Approved Test'}
            </button>
          </div>

          {!preview && (
            <div className="lab-cmd-bar">
              <form className="lab-cmd-form" onSubmit={(e) => void execCommand(e)}>
                <select
                  aria-label="Approved security test scenario"
                  value={scenario}
                  onChange={(e) => {
                    const next = e.target.value
                    setScenario(next)
                    setCommand(scenarioCommand(next))
                  }}
                >
                  {state.allowedScenarios.map((sc) => (
                    <option key={sc} value={sc}>
                      {sc}
                    </option>
                  ))}
                </select>
                <input
                  aria-label="Allowlisted kronos-lab command"
                  value={command}
                  onChange={(e) => setCommand(e.target.value)}
                  placeholder="kronos-lab camera status"
                />
                <button className="lab-primary" type="submit" disabled={busy}>
                  <Terminal size={15} />
                  Execute
                </button>
              </form>
              {state.allowedCommands.length > 0 && (
                <div className="lab-cmd-chips" aria-label="Allowlisted command shortcuts">
                  {state.allowedCommands.slice(0, 8).map((cmd) => (
                    <button
                      key={cmd}
                      type="button"
                      onClick={() => {
                        setCommand(cmd)
                      }}
                    >
                      {cmd}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <p className="lab-detail">
            Scenario · {scenario}
            {!preview && status ? ' · WebSocket: ' + status : ''}
          </p>

          <div className="lab-terminals">
            {(['device', 'test'] as const).map((channel) => {
              const lines = state.lines.filter((row) => row.channel === channel)
              return (
                <section
                  className="lab-terminal"
                  key={channel}
                  aria-label={channel + ' terminal'}
                >
                  <header className="lab-term-head">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <Terminal size={18} />
                      <h3>
                        {channel === 'device'
                          ? 'Virtual IP camera (iot-cam-01)'
                          : 'Security test terminal'}
                      </h3>
                    </div>
                    {!preview && (
                      <button
                        type="button"
                        className="lab-term-clear"
                        onClick={() => void clearChannel(channel)}
                        aria-label={'Clear ' + channel + ' logs'}
                      >
                        <Trash2 size={12} /> Clear
                      </button>
                    )}
                  </header>
                  <div className="lab-term-sub">
                    {preview ? 'Sample transcript' : 'WebSocket stream'} · UTC
                  </div>
                  <div
                    className="lab-output"
                    tabIndex={0}
                    aria-label={channel + ' transcript'}
                  >
                    {lines.length === 0 ? (
                      <p>Waiting for output…</p>
                    ) : (
                      lines.map((row) => (
                        <div key={row.id}>
                          <time dateTime={row.time}>{timeOf(row.time)}</time>
                          <span>{row.text}</span>
                        </div>
                      ))
                    )}
                  </div>
                </section>
              )
            })}
          </div>

          <div className="lab-panel">
            <div className="lab-row">
              <div>
                <h3>Live ML detection feed</h3>
                <p>Detections produced during sandboxed camera monitoring and test execution.</p>
              </div>
              <button
                className="lab-secondary"
                onClick={() =>
                  download(
                    'kronos-lab-logs.txt',
                    [
                      'KRONOS • laboratory transcript',
                      ...state.lines.map((row) =>
                        [row.time, row.channel, row.text].filter(Boolean).join(' | '),
                      ),
                    ].join('\n'),
                  )
                }
              >
                <Download size={15} />
                Download Logs
              </button>
            </div>
            <div className="lab-findings">
              {state.detections.length ? (
                state.detections.map((det) => (
                  <div key={det.id}>
                    <Check size={16} />
                    <span>
                      <strong>{det.attack}</strong> · {det.sourceIp} · {det.riskLabel}
                    </span>
                    {det.incidentId && (
                      <Link to={'/app/incidents/' + encodeURIComponent(det.incidentId)}>
                        Inspect #{det.incidentId}
                      </Link>
                    )}
                    <small>{timeOf(det.time)} UTC</small>
                  </div>
                ))
              ) : (
                <span>
                  Start the virtual IP camera and monitoring, then run a baseline burst or approved test scenario.
                </span>
              )}
            </div>
          </div>
        </>
      )}
    </>
  )
}

function Replay({ preview }: { preview: boolean }) {
  const [state, setState] = useState<ReplayState | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [retry, setRetry] = useState(0)
  const generation = useRef(0)
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  useEffect(() => {
    if (preview) return
    let active = true
    let timer: ReturnType<typeof setTimeout>
    async function refresh() {
      const revision = generation.current
      try {
        const data = readReplay(
          await request<unknown>('replay', { action: 'status' }),
        )
        if (!active || generation.current !== revision) return
        setState(data)
        setError('')
        if (data.running) timer = setTimeout(() => void refresh(), 1800)
      } catch (e) {
        if (active && generation.current === revision) {
          setState(null)
          setError(message(e))
        }
      }
    }
    void refresh()
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [preview, retry])

  async function sendReplay(action: 'start' | 'pause' | 'resume' | 'stop' | 'reset') {
    if (busy || preview) return
    generation.current++
    setBusy(true)
    setError('')
    try {
      const next = readReplay(
        await request<unknown>('replay', { action }),
      )
      if (mounted.current) {
        setState(next)
        setRetry((n) => n + 1)
      }
    } catch (e) {
      if (mounted.current) setError(message(e))
    } finally {
      if (mounted.current) setBusy(false)
    }
  }

  const cm = state?.confusionMatrix
  return (
    <div className="lab-panel">
      <span className="lab-kicker">
        <Layers3 size={15} />
        Backend replay
      </span>
      <h2>CICIoT2023 dataset replay</h2>
      <p>
        Stream real CICIoT2023 test observations through the two-stage XGBoost detector and inspect real accuracy &amp; confusion counts.
      </p>
      {error && (
        <div className="lab-error" role="alert">
          {error}{' '}
          <button onClick={() => setRetry((n) => n + 1)}>Reload status</button>
        </div>
      )}
      {!state && !error && <p role="status">Reading replay status…</p>}
      {state && (
        <>
          <div className="lab-playback">
            <div className="lab-row">
              <b>
                {state.running
                  ? 'Playing'
                  : state.paused
                    ? 'Paused'
                    : state.completed && state.total && state.completed >= state.total
                      ? 'Complete'
                      : 'Ready'}
              </b>
              <span>
                {state.completed} of {state.total || 'queued'} observations
              </span>
            </div>
            <progress
              max={state.total || 1}
              value={state.completed}
              aria-label="Replay progress"
            />
          </div>
          <div className="lab-run-actions">
            {!state.running && !state.paused && (
              <button
                className="lab-primary"
                disabled={busy}
                onClick={() => void sendReplay('start')}
              >
                <Play size={15} />
                Start replay
              </button>
            )}
            {state.running && (
              <button
                disabled={busy}
                onClick={() => void sendReplay('pause')}
              >
                <Pause size={15} />
                Pause
              </button>
            )}
            {state.paused && (
              <button
                className="lab-primary"
                disabled={busy}
                onClick={() => void sendReplay('resume')}
              >
                <Play size={15} />
                Resume
              </button>
            )}
            {(state.running || state.paused) && (
              <button
                disabled={busy}
                onClick={() => void sendReplay('stop')}
              >
                <Square size={15} />
                Stop replay
              </button>
            )}
            <button
              disabled={busy}
              onClick={() => void sendReplay('reset')}
            >
              <RotateCcw size={15} />
              Reset
            </button>
          </div>
          <div className="lab-matrix">
            <div>
              <small>Accuracy</small>
              <strong>
                {state.accuracyPercent != null ? `${state.accuracyPercent.toFixed(1)}%` : '—'}
              </strong>
            </div>
            <div>
              <small>Attacks detected</small>
              <strong>{state.detectedAttacks ?? 0}</strong>
            </div>
            <div>
              <small>Benign flows</small>
              <strong>{state.detectedBenign ?? 0}</strong>
            </div>
            {cm && (
              <>
                <div>
                  <small>True Pos / Neg</small>
                  <strong>
                    {str(cm.tp, '0')} / {str(cm.tn, '0')}
                  </strong>
                </div>
                <div>
                  <small>False Pos / Neg</small>
                  <strong>
                    {str(cm.fp, '0')} / {str(cm.fn, '0')}
                  </strong>
                </div>
              </>
            )}
          </div>
          <h3>Recent observations</h3>
          <div className="lab-events">
            {state.records.length ? (
              state.records.map((rec) => (
                <div key={rec.id}>
                  <time>{timeOf(rec.time)} UTC</time>
                  <div>
                    <b>{rec.observation}</b>
                    <small>{rec.source}</small>
                  </div>
                  <strong>{rec.verdict}</strong>
                </div>
              ))
            ) : (
              <p>Observations appear as the dataset recording plays.</p>
            )}
          </div>
        </>
      )}
    </div>
  )
}

const maxBytes = 50 * 1024 * 1024
type HeaderInfo = { format: string; bytes: number }
async function inspectHeader(file: File): Promise<HeaderInfo> {
  if (!/\.(pcap|pcapng)$/i.test(file.name))
    throw new Error('Choose a .pcap or .pcapng file.')
  if (file.size < 24 || file.size > maxBytes)
    throw new Error('Choose a capture between 24 bytes and 50 MiB.')
  const bytes = new Uint8Array(await file.slice(0, 28).arrayBuffer())
  const view = new DataView(bytes.buffer)
  let format = 'PCAP'
  if (view.getUint32(0, false) === 0x0a0d0d0a) {
    const bom = view.getUint32(8, false)
    const little = bom === 0x4d3c2b1a
    if (!little && bom !== 0x1a2b3c4d)
      throw new Error(
        'The PCAPNG section header is incomplete or has an unknown byte order.',
      )
    const length = view.getUint32(4, little)
    const trailer =
      file.size >= length && length >= 28 && length <= file.size
        ? new DataView(
            await file.slice(length - 4, length).arrayBuffer(),
          ).getUint32(0, little)
        : null
    const major = view.getUint16(12, little)
    if (length < 28 || major !== 1)
      throw new Error('Unsupported PCAPNG section header.')
    if (trailer !== length)
      throw new Error('The PCAPNG section header lengths do not match.')
    format = 'PCAPNG'
  } else {
    const magic = view.getUint32(0, false)
    const little = magic === 0xd4c3b2a1 || magic === 0x4d3cb2a1
    const big = magic === 0xa1b2c3d4 || magic === 0xa1b23c4d
    if (!little && !big) throw new Error('The file header is not a capture.')
    const major = view.getUint16(4, little)
    const minor = view.getUint16(6, little)
    const snaplen = view.getUint32(16, little)
    if (major !== 2 || minor !== 4 || !snaplen)
      throw new Error('Unsupported PCAP header.')
  }
  return { format, bytes: file.size }
}

function Capture({ preview }: { preview: boolean }) {
  const [file, setFile] = useState<File | null>(null)
  const [info, setInfo] = useState<HeaderInfo | null>(null)
  const [result, setResult] = useState<CaptureResult | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const sequence = useRef(0)
  useEffect(
    () => () => {
      sequence.current++
    },
    [],
  )
  async function choose(next: File | undefined) {
    const current = ++sequence.current
    setFile(null)
    setInfo(null)
    setResult(null)
    setError('')
    setBusy(!!next)
    if (!next) return
    try {
      const header = await inspectHeader(next)
      if (sequence.current === current) {
        setFile(next)
        setInfo(header)
      }
    } catch (e) {
      if (sequence.current === current) setError(message(e))
    } finally {
      if (sequence.current === current) setBusy(false)
    }
  }
  async function analyze() {
    if (preview || !file || !info || busy) return
    const current = ++sequence.current
    setBusy(true)
    setResult(null)
    setError('')
    const form = new FormData()
    form.append('file', file)
    try {
      const data = readCapture(await request<unknown>('pcap', form))
      if (current === sequence.current) setResult(data)
    } catch (e) {
      if (current === sequence.current) setError(message(e))
    } finally {
      if (current === sequence.current) setBusy(false)
    }
  }
  return (
    <section className="lab-panel">
      <span className="lab-kicker">
        <FileSearch size={15} />
        Offline capture
      </span>
      <h2>Inspect a capture file</h2>
      <p>
        Check the header locally, then upload the packet capture to KRONOS for flow extraction and two-stage ML threat detection.
      </p>
      <label className="lab-drop">
        <Upload />
        <strong>Choose a packet capture</strong>
        <span>.pcap or .pcapng · up to 50 MiB</span>
        <input
          type="file"
          accept=".pcap,.pcapng"
          aria-label="Choose a packet capture"
          onChange={(e) => void choose(e.target.files?.[0])}
        />
      </label>
      {error && (
        <div role="alert" className="lab-error">
          {error}
        </div>
      )}
      {busy && <p role="status">Analyzing capture…</p>}
      {file && info && (
        <div className="lab-capture-info">
          <div>
            <small>File</small>
            <strong>{file.name}</strong>
          </div>
          <div>
            <small>Header format</small>
            <strong>{info.format}</strong>
          </div>
          <div>
            <small>Size</small>
            <strong>{info.bytes.toLocaleString()} bytes</strong>
          </div>
        </div>
      )}
      {!preview && (
        <button
          className="lab-primary"
          disabled={busy || !info}
          onClick={() => void analyze()}
        >
          <ScanLine size={16} />
          Upload and analyze
        </button>
      )}
      {result && (
        <div className="lab-findings">
          <h3>Capture analysis</h3>
          <p>{result.summary}</p>
          <p>
            {result.packets} packets · {result.flows} flows
          </p>
          {result.detections.length ? (
            <ul>
              {result.detections.map((v, i) => (
                <li key={i}>{v}</li>
              ))}
            </ul>
          ) : (
            <p>No threat signatures detected in the uploaded capture.</p>
          )}
        </div>
      )}
    </section>
  )
}

export default function Developer() {
  const { pathname } = useLocation()
  const { mode } = useSession()
  const preview = mode === 'preview'
  const tab = pathname.split('/').filter(Boolean)[2] || 'home'
  return (
    <div className="lab-workspace">
      <Frame tab={tab} preview={preview} />
      {tab === 'lab' && <Laboratory key={mode} preview={preview} />}
      {tab === 'replay' && <Replay key={mode} preview={preview} />}
      {tab === 'pcap' && <Capture key={mode} preview={preview} />}
      {tab === 'home' && (
        <>
          <div className="lab-banner">
            <div>
              <span className="lab-cap">
                <FlaskConical size={15} /> Advanced workspace
              </span>
              <h2>Laboratory workbench</h2>
              <p>
                Operate the sandboxed virtual IP camera, replay CICIoT2023 datasets or submit a packet capture for inspection.
              </p>
            </div>
            <div className="lab-path-art" aria-hidden="true">
              <CircuitBoard />
              <i />
              <Radio />
              <i />
              <FileSearch />
            </div>
          </div>
          <div className="lab-tools">
            {pages.map(({ slug, title, description, icon: Icon, color }) => (
              <Link key={slug} to={'/app/developer/' + slug}>
                <span className={'lab-tool-ico ' + color}>
                  <Icon />
                </span>
                <h3>{title}</h3>
                <p>{description}</p>
              </Link>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
