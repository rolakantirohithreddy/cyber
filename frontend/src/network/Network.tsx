import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Activity,
  ChevronDown,
  CircuitBoard,
  Cpu,
  Database,
  Fingerprint,
  Focus,
  HardDrive,
  Link2,
  ListFilter,
  Play,
  Radio,
  ScanLine,
  Search,
  ShieldCheck,
  Square,
  StepForward,
  Waypoints,
  X,
} from 'lucide-react'
import { z } from 'zod'
import { request, subscribe } from '../api/client'
import { workspaceSchema } from '../api/schema'
import { useSession, useWorkspace } from '../state'
import { usePersonalPreferences } from '../personal/Personal'
import { ActivityBars, Topology } from '../visuals'
import type { Device, Flow } from '../data/types'
import { count, date, hour, message } from '../util'
import './network.css'

const iso = z.iso.datetime({ offset: true })
const challengeSchema = z.object({
  challengeId: z.string().min(1),
  instructions: z.string().min(1),
  expiresAt: iso,
})
const pairingStatus = z.discriminatedUnion('status', [
  z.object({ status: z.literal('verified'), deviceId: z.string().min(1) }),
  z.object({ status: z.enum(['pending', 'rejected', 'expired']) }),
])
const monitorState = z.object({
  running: z.boolean(),
  interfaceId: z.string().min(1).nullable(),
})
const flowEvent = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('flow'),
    flow: workspaceSchema.shape.flows.element,
  }),
  monitorState.extend({ type: z.literal('state') }),
])
type RunState = z.infer<typeof monitorState>
interface SampleRun {
  interfaceId: string
  count: number
  started: boolean
}

function formatTime(when: string) {
  return date(when) + ' · ' + hour(when) + ' UTC'
}
function Status({ value }: { value: string }) {
  return (
    <span
      className={
        'net-status ' +
        (/Online|Running|Connected|Available|Verified/.test(value)
          ? 'net-good'
          : '')
      }
    >
      <i aria-hidden="true" />
      {value}
    </span>
  )
}
function Select({
  label,
  value,
  onChange,
  children,
  disabled,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  children: ReactNode
  disabled?: boolean
}) {
  return (
    <label className="net-select">
      <span>{label}</span>
      <span>
        <select
          aria-label={label}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
        >
          {children}
        </select>
        <ChevronDown size={14} />
      </span>
    </label>
  )
}
function SearchBox({
  value,
  onChange,
  placeholder,
}: {
  value: string
  onChange: (value: string) => void
  placeholder: string
}) {
  return (
    <label className="net-search">
      <Search size={17} />
      <input
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  )
}
function Modal({
  title,
  onClose,
  children,
  drawer = false,
}: {
  title: string
  onClose: () => void
  children: ReactNode
  drawer?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null),
    id = useId()
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={'net-dialog' + (drawer ? ' net-drawer' : '')}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === ref.current) {
          const box = ref.current!.getBoundingClientRect()
          if (
            e.clientX < box.left ||
            e.clientX > box.right ||
            e.clientY < box.top ||
            e.clientY > box.bottom
          )
            onClose()
        }
      }}
    >
      <div className="net-dialog-head">
        <h2 id={id}>{title}</h2>
        <button
          className="net-ico"
          type="button"
          aria-label="Close dialog"
          onClick={onClose}
        >
          <X size={19} />
        </button>
      </div>
      {children}
    </dialog>
  )
}

function PairDevice({
  onClose,
  onPaired,
}: {
  onClose: () => void
  onPaired: (id: string) => void
}) {
  const { mode } = useSession(),
    { data, mutate, reload } = useWorkspace()
  const [name, setName] = useState(''),
    [phase, setPhase] = useState<'name' | 'challenge' | 'done'>('name')
  const [challenge, setChallenge] = useState<z.infer<
    typeof challengeSchema
  > | null>(null)
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [feedback, setFeedback] = useState(''),
    [deviceId, setDeviceId] = useState('')
  const [expired, setExpired] = useState(false)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  useEffect(() => {
    if (!challenge || phase !== 'challenge') return
    const delay = Date.parse(challenge.expiresAt) - Date.now()
    if (delay <= 0) {
      setExpired(true)
      return
    }
    const timer = window.setTimeout(
      () => setExpired(true),
      Math.min(delay, 2147483647),
    )
    return () => clearTimeout(timer)
  }, [challenge, phase])
  async function begin(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) {
      setError('Enter an agent name.')
      return
    }
    setBusy(true)
    setError('')
    setFeedback('')
    setExpired(false)
    try {
      if (mode === 'connected') {
        const result = challengeSchema.safeParse(
          await request('pairBegin', { name: name.trim() }),
        )
        if (!result.success)
          throw new Error('Invalid pairing challenge from the backend.')
        if (alive.current) setChallenge(result.data)
      }
      if (alive.current) setPhase('challenge')
    } catch (e) {
      if (alive.current) setError(message(e))
    } finally {
      if (alive.current) setBusy(false)
    }
  }
  async function verify() {
    setBusy(true)
    setError('')
    setFeedback('')
    try {
      let id = ''
      if (mode === 'preview') {
        const existing = data.devices.find((d) => d.id === 'KRONOS-DEMO-AGENT')
        if (existing)
          throw new Error(
            'The sample remote agent is already paired in this workspace.',
          )
        id = 'KRONOS-DEMO-AGENT'
        const device: Device = {
          id,
          name: name.trim(),
          type: 'Controller',
          ip: null,
          status: 'Online',
          lastSeen: data.asOf,
          source: 'Virtual device',
          location: 'Virtual pairing preview',
          x: 0.07,
          y: 0.95,
        }
        await mutate('previewPairDevice', { device })
      } else {
        if (!challenge || expired)
          throw new Error(
            'The pairing challenge expired. Start a new challenge.',
          )
        const result = pairingStatus.safeParse(
          await request('pairStatus', { challengeId: challenge.challengeId }),
        )
        if (!result.success)
          throw new Error('Invalid pairing status from the backend.')
        const response = result.data
        if (response.status === 'pending') {
          if (alive.current)
            setFeedback('Waiting for the remote agent to prove its identity.')
          return
        }
        if (response.status !== 'verified') {
          if (alive.current) setExpired(true)
          throw new Error(
            response.status === 'rejected'
              ? 'The backend rejected this pairing. Start a new challenge.'
              : 'The pairing challenge expired. Start a new challenge.',
          )
        }
        id = response.deviceId
        await reload()
      }
      if (alive.current) {
        setDeviceId(id)
        setPhase('done')
      }
    } catch (e) {
      if (alive.current) setError(message(e))
    } finally {
      if (alive.current) setBusy(false)
    }
  }
  return (
    <Modal title="Connect a device" onClose={onClose}>
      <span className="net-modal-mark">
        <Fingerprint size={28} />
      </span>
      {phase === 'name' && (
        <form onSubmit={begin}>
          <h3>Pair a remote monitoring agent</h3>
          <p>
            {mode === 'preview'
              ? 'Try a local pairing walkthrough with one virtual agent.'
              : 'Start a pairing challenge and complete it on the remote agent.'}
          </p>
          <label className="net-field">
            Agent name
            <input
              required
              maxLength={64}
              value={name}
              placeholder="e.g. East studio agent"
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <button className="net-primary" disabled={busy}>
            {busy ? 'Requesting challenge…' : 'Begin pairing'}
          </button>
        </form>
      )}
      {phase === 'challenge' && (
        <div>
          <h3>
            {mode === 'preview'
              ? 'Confirm the sample agent'
              : 'Verify the remote agent'}
          </h3>
          {mode === 'preview' ? (
            <>
              <p>
                This step simulates a successful identity challenge for{' '}
                <strong>{name}</strong>. The sample stays in your preview
                workspace.
              </p>
              <div className="net-callout">
                <ShieldCheck size={21} />
                <span>Virtual device only · No network connection</span>
              </div>
            </>
          ) : (
            <>
              <p className="net-instructions">{challenge?.instructions}</p>
              {challenge && (
                <small>Expires {formatTime(challenge.expiresAt)}</small>
              )}
            </>
          )}
          {expired ? (
            <button
              className="net-primary"
              onClick={() => {
                setPhase('name')
                setChallenge(null)
                setError('')
                setFeedback('')
              }}
            >
              Start a new challenge
            </button>
          ) : (
            <button className="net-primary" disabled={busy} onClick={verify}>
              {busy
                ? 'Checking…'
                : mode === 'preview'
                  ? 'Simulate agent verification'
                  : 'Check verification'}
            </button>
          )}
        </div>
      )}
      {phase === 'done' && (
        <div>
          <h3>
            {mode === 'preview' ? 'Sample device paired' : 'Agent verified'}
          </h3>
          <p>
            {name} is linked to this workspace. Its device record is ready to
            inspect.
          </p>
          <button className="net-primary" onClick={() => onPaired(deviceId)}>
            View device
          </button>
        </div>
      )}
      {feedback && (
        <p role="status" className="net-feedback">
          {feedback}
        </p>
      )}
      {error && (
        <p role="alert" className="net-error">
          {error}
        </p>
      )}
    </Modal>
  )
}

function DeviceDetails({
  device,
  onClose,
}: {
  device: Device
  onClose: () => void
}) {
  const { data } = useWorkspace()
  const related = data.incidents.filter((r) => r.deviceId === device.id)
  const links = data.links.filter((link) =>
    [link.source, link.target].includes(device.id),
  )
  return (
    <Modal title="Device details" onClose={onClose} drawer>
      <div className="net-device-intro">
        <span className="net-modal-mark">
          <Cpu size={29} />
        </span>
        <Status value={device.status} />
      </div>
      <h3>{device.name}</h3>
      <p>{device.location || 'Location unavailable'}</p>
      <dl className="net-dl">
        {[
          ['Device ID', device.id],
          ['Type', device.type],
          ['Address', device.ip ?? 'Unknown'],
          ['Observation source', device.source],
          ['Last seen', formatTime(device.lastSeen)],
        ].map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <h4>Network relationships</h4>
      {links.length ? (
        <ul className="net-links">
          {links.map((link) => {
            const other = link.source === device.id ? link.target : link.source
            return (
              <li key={link.source + link.target}>
                <Link2 size={15} />
                <span>
                  {data.devices.find((d) => d.id === other)?.name ?? other}
                </span>
                <small>{link.basis}</small>
              </li>
            )
          })}
        </ul>
      ) : (
        <p>No relationship recorded.</p>
      )}
      <h4>Associated incidents</h4>
      {related.length ? (
        <ul className="net-linked-cases">
          {related.map((i) => (
            <li key={i.id}>
              <Link to={'/app/incidents/' + encodeURIComponent(i.id)}>
                {i.title}
                <small>
                  {i.id} · {date(i.time)}
                </small>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p>No incidents linked to this device.</p>
      )}
    </Modal>
  )
}

export function Network() {
  const { data } = useWorkspace(),
    { mode } = useSession()
  const [params, setParams] = useSearchParams(),
    [search, setSearch] = useState(''),
    [kind, setKind] = useState(''),
    [status, setStatus] = useState('')
  const [active, setActive] = useState<string | null>(null),
    [pair, setPair] = useState(false)
  const tab = params.get('tab') === 'devices' ? 'Devices' : 'Topology'
  const requestedDevice = params.get('device')
  useEffect(() => {
    if (requestedDevice) setActive(requestedDevice)
  }, [requestedDevice])
  const device = data.devices.find((d) => d.id === active)
  const kinds = Array.from(new Set(data.devices.map((d) => d.type))).sort()
  const filtered = data.devices.filter(
    (d) =>
      (!kind || kind === d.type) &&
      (!status || d.status === status) &&
      [d.name, d.id, d.type, d.ip ?? '', d.source, d.location]
        .join(' ')
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  )
  const online = data.devices.filter((d) => d.status === 'Online').length
  const counts = Array.from(new Set(data.devices.map((d) => d.type)))
    .map((type) => ({
      type,
      value: data.devices.filter((d) => d.type === type).length,
    }))
    .sort((a, b) => b.value - a.value)
  return (
    <section className="net-page">
      <header className="net-heading">
        <div>
          <div className="net-eyebrow">
            <Waypoints size={15} /> Device inventory
          </div>
          <h1>Network</h1>
          <p>
            Explore device relationships and trace the incidents linked to each
            endpoint.
          </p>
        </div>
        <button className="net-primary" onClick={() => setPair(true)}>
          <Link2 size={17} />
          Connect Device
        </button>
      </header>
      <div className="net-tabline">
        <div className="net-tabs" role="group" aria-label="Network views">
          {(['Topology', 'Devices'] as const).map((t) => (
            <button
              key={t}
              aria-pressed={tab === t}
              onClick={() =>
                setParams(t === 'Devices' ? { tab: 'devices' } : {}, {
                  replace: true,
                })
              }
            >
              {t === 'Topology' ? (
                <Waypoints size={16} />
              ) : (
                <HardDrive size={16} />
              )}{' '}
              {t}
            </button>
          ))}
        </div>
        <small>
          {mode === 'preview' ? 'Illustrative workspace' : 'Inventory snapshot'}{' '}
          · {formatTime(data.asOf)}
        </small>
      </div>
      {tab === 'Topology' ? (
        <div className="net-map-layout">
          <article className="net-panel net-map-panel">
            <div className="net-section-head">
              <div>
                <h2>Network topology</h2>
                <p>
                  Select a device to inspect its connections and incident
                  history.
                </p>
              </div>
              <Focus size={20} />
            </div>
            <Topology
              nodes={data.devices.map((d) => ({
                id: d.id,
                label: d.name,
                kind: d.type,
                status: d.status,
                x: d.x,
                y: d.y,
              }))}
              edges={data.links}
              selectedId={active ?? undefined}
              onSelect={setActive}
            />
          </article>
          <aside className="net-summary">
            <div className="net-summary-lead">
              <div className="net-eyebrow">
                <CircuitBoard size={15} /> Inventory
              </div>
              <div className="net-big-count">{data.devices.length}</div>
              <h2>Registered devices</h2>
              <p>
                {online} online · {data.devices.length - online} offline
              </p>
            </div>
            <div className="net-types">
              <h3>Device types</h3>
              {counts.map((c) => (
                <div key={c.type}>
                  <span>{c.type}</span>
                  <i aria-hidden="true">
                    <b
                      style={{
                        width:
                          (100 * c.value) / Math.max(1, counts[0].value) + '%',
                      }}
                    />
                  </i>
                  <strong>{c.value}</strong>
                </div>
              ))}
            </div>
          </aside>
        </div>
      ) : (
        <article className="net-panel">
          <div className="net-section-head">
            <div>
              <h2>Device inventory</h2>
              <p>
                {filtered.length} of {data.devices.length} registered devices
              </p>
            </div>
            <ListFilter size={20} />
          </div>
          <div className="net-filter">
            <SearchBox
              value={search}
              onChange={setSearch}
              placeholder="Search devices or addresses"
            />
            <Select label="Device type" value={kind} onChange={setKind}>
              <option value="">All types</option>
              {kinds.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </Select>
            <Select label="Status" value={status} onChange={setStatus}>
              <option value="">All statuses</option>
              <option>Online</option>
              <option>Offline</option>
            </Select>
          </div>
          <div className="net-table-wrap">
            <table>
              <thead>
                <tr>
                  {[
                    'Device',
                    'IP address',
                    'Source',
                    'Status',
                    'Last seen (UTC)',
                  ].map((h) => (
                    <th key={h} scope="col">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((d) => (
                  <tr key={d.id}>
                    <td>
                      <button
                        className="net-table-link"
                        onClick={() => setActive(d.id)}
                      >
                        {d.name}
                      </button>
                      <small>
                        {d.type} · {d.id}
                      </small>
                    </td>
                    <td>
                      <code>{d.ip ?? 'Unknown'}</code>
                    </td>
                    <td>{d.source}</td>
                    <td>
                      <Status value={d.status} />
                    </td>
                    <td>
                      {date(d.lastSeen)} · {hour(d.lastSeen)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!filtered.length && (
            <p className="net-empty">No matching devices.</p>
          )}
        </article>
      )}
      {device && (
        <DeviceDetails
          device={device}
          onClose={() => {
            setActive(null)
            if (requestedDevice) {
              const next = new URLSearchParams(params)
              next.delete('device')
              setParams(next, { replace: true })
            }
          }}
        />
      )}
      {pair && (
        <PairDevice
          onClose={() => setPair(false)}
          onPaired={(id) => {
            setPair(false)
            setParams({ tab: 'devices' })
            setActive(id)
          }}
        />
      )}
    </section>
  )
}

function readSampleRun(): SampleRun {
  const fallback = { interfaceId: '', count: 0, started: false }
  try {
    const raw = JSON.parse(
      sessionStorage.getItem('prism:network-sample-run') ?? 'null',
    )
    if (
      raw &&
      typeof raw.interfaceId === 'string' &&
      Number.isSafeInteger(raw.count) &&
      raw.count >= 0 &&
      typeof raw.started === 'boolean'
    )
      return raw
  } catch {
    /* A private browsing session can disable storage. */
  }
  return fallback
}

function MonitorMetric({
  icon,
  caption,
  value,
  detail,
}: {
  icon: ReactNode
  caption: string
  value: string
  detail: string
}) {
  return (
    <article className="net-stat">
      <span className="net-stat-icon">{icon}</span>
      <div>
        <small>{caption}</small>
        <strong>{value}</strong>
        <p>{detail}</p>
      </div>
    </article>
  )
}

export function Monitoring() {
  const { data, mutate } = useWorkspace(),
    { mode } = useSession(),
    { preferredInterface } = usePersonalPreferences()
  const [sample, setSample] = useState<SampleRun>(() =>
    mode === 'preview'
      ? readSampleRun()
      : { interfaceId: '', count: 0, started: false },
  )
  const defaultInterface =
    data.interfaces.find((i) => i.id === preferredInterface && i.available) ??
    data.interfaces.find((i) => i.available)
  const [selectedInterface, setSelectedInterface] = useState(() =>
    mode === 'preview' && sample.started
      ? sample.interfaceId
      : (defaultInterface?.id ?? ''),
  )
  const [serverState, setServerState] = useState<RunState | null>(null),
    [streamStatus, setStreamStatus] = useState('')
  const [streamFlows, setStreamFlows] = useState<Flow[]>([]),
    [stateError, setStateError] = useState(''),
    [streamError, setStreamError] = useState('')
  const [retry, setRetry] = useState(0),
    [busy, setBusy] = useState(false),
    [problem, setProblem] = useState('')
  const [search, setSearch] = useState(''),
    [protocol, setProtocol] = useState(''),
    [source, setSource] = useState(''),
    [range, setRange] = useState('12')
  const preview = mode === 'preview',
    running = preview
      ? data.vitals.monitoring === 'Running (sample)'
      : (serverState?.running ?? false)
  const interfaceId =
    running && !preview ? (serverState?.interfaceId ?? '') : selectedInterface
  const networkInterface = data.interfaces.find((i) => i.id === interfaceId)
  const sampleSequence = useMemo(
    () =>
      data.flows
        .filter((flow) => flow.source === networkInterface?.source)
        .slice()
        .sort((a, b) => a.time.localeCompare(b.time)),
    [data.flows, networkInterface?.source],
  )
  useEffect(() => {
    if (mode !== 'connected') return
    let active = true,
      revision = 0
    setStateError('')
    setStreamError('')
    setServerState(null)
    const apply = (state: RunState) => {
      setServerState(state)
      if (state.interfaceId) setSelectedInterface(state.interfaceId)
    }
    const revisionAtFetch = revision
    void request('monitorStatus')
      .then((raw) => {
        if (!active || revision !== revisionAtFetch) return
        const parsed = monitorState.safeParse(raw)
        if (!parsed.success)
          throw new Error(
            'Invalid monitoring status. Check the backend mapping.',
          )
        apply(parsed.data)
      })
      .catch((err) => {
        if (active) setStateError(message(err))
      })
    let detach = () => {}
    try {
      detach = subscribe(
        'monitorStream',
        (raw) => {
          if (!active) return
          const event = flowEvent.safeParse(raw)
          if (!event.success) {
            setStreamError(
              'Invalid monitoring stream event. Check the stream mapping.',
            )
            return
          }
          setStreamError('')
          if (event.data.type === 'flow') {
            const next = event.data.flow
            setStreamFlows((previous) =>
              [next, ...previous.filter((item) => item.id !== next.id)].slice(
                0,
                500,
              ),
            )
          } else {
            revision++
            setStateError('')
            apply(event.data)
          }
        },
        (status) => {
          if (active) setStreamStatus(status)
        },
      )
    } catch (err) {
      setStreamError(message(err))
    }
    return () => {
      active = false
      detach()
    }
  }, [mode, retry])

  const rows = useMemo(() => {
    if (preview)
      return sample.started
        ? sampleSequence.slice(0, sample.count).reverse()
        : data.flows
    const index = new Map(data.flows.map((item) => [item.id, item]))
    streamFlows.forEach((item) => index.set(item.id, item))
    return Array.from(index.values()).sort((a, b) =>
      b.time.localeCompare(a.time),
    )
  }, [data.flows, preview, sample, sampleSequence, streamFlows])
  const visible = rows.filter(
    (row) =>
      (!protocol || protocol === row.protocol) &&
      (!source || source === row.source) &&
      [
        row.src,
        row.dst,
        row.id,
        row.protocol,
        row.deviceId,
        row.incidentId ?? '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  )
  const incidents = Array.from(
    new Set(
      visible.map((row) => row.incidentId).filter((id): id is string => !!id),
    ),
  )
    .map((id) => data.incidents.find((item) => item.id === id))
    .filter((item) => !!item)
  const options = Array.from(
    new Set(data.flows.concat(streamFlows).map((item) => item.protocol)),
  ).sort()
  const timeline = data.traffic
    .slice()
    .sort((a, b) => a.time.localeCompare(b.time))
    .slice(-Number(range))
    .map((bucket) => ({
      label: hour(bucket.time),
      benign: bucket.benign,
      threat: bucket.threats,
    }))

  function storeSample(next: SampleRun) {
    setSample(next)
    try {
      sessionStorage.setItem('prism:network-sample-run', JSON.stringify(next))
    } catch {
      /* Preview still works in memory. */
    }
  }
  async function control(action: 'start' | 'stop') {
    setBusy(true)
    setProblem('')
    try {
      if (action === 'start' && !networkInterface?.available)
        throw Error('Select an available network interface.')
      if (preview) {
        await mutate('previewMonitor', {
          running: action === 'start',
          interfaceId: interfaceId || null,
        })
        if (action === 'start')
          storeSample({
            interfaceId,
            count: Math.min(1, sampleSequence.length),
            started: true,
          })
      } else {
        const result = monitorState.safeParse(
          await request('monitorControl', {
            action,
            interfaceId: interfaceId || null,
          }),
        )
        if (!result.success)
          throw Error(
            'Invalid monitoring response. Refresh the backend status before retrying.',
          )
        setServerState(result.data)
        if (result.data.interfaceId)
          setSelectedInterface(result.data.interfaceId)
      }
    } catch (e) {
      setProblem(message(e))
    } finally {
      setBusy(false)
    }
  }
  const captureTitle = preview ? 'Sample capture session' : 'Capture session'
  const displayedState = running
    ? 'Running'
    : !preview && !serverState
      ? 'Unavailable'
      : 'Stopped'
  return (
    <section className="net-page">
      <header className="net-heading">
        <div>
          <div className="net-eyebrow">
            <Radio size={15} /> Observation console
          </div>
          <h1>Live Monitoring</h1>
          <p>
            {preview
              ? 'Inspect recorded example flows or step through a sample capture.'
              : 'Inspect interface observations, traffic volume and recent detections.'}
          </p>
        </div>
        <Status
          value={preview ? 'Preview workspace' : streamStatus || 'Connecting'}
        />
      </header>
      <article className="net-session">
        <div>
          <span className="net-session-sign">
            <Radio size={23} />
          </span>
          <div>
            <h2>{captureTitle}</h2>
            <p>
              {preview
                ? 'Local simulation · Recorded data'
                : streamStatus || 'Waiting for stream'}
            </p>
          </div>
        </div>
        <div className="net-session-controls">
          <Select
            label="Network interface"
            value={interfaceId}
            disabled={busy || running}
            onChange={(id) => {
              setSelectedInterface(id)
              if (preview && sample.started)
                storeSample({ started: false, interfaceId: id, count: 0 })
            }}
          >
            {!interfaceId && <option value="">Select an interface</option>}
            {data.interfaces.map((i) => (
              <option key={i.id} value={i.id} disabled={!i.available}>
                {i.name}
                {i.available ? '' : ' · Unavailable'}
              </option>
            ))}
          </Select>
          <button
            className={'net-primary' + (running ? ' net-stop' : '')}
            disabled={
              busy ||
              (!running && !networkInterface?.available) ||
              (!preview && !serverState)
            }
            onClick={() => void control(running ? 'stop' : 'start')}
          >
            {running ? <Square size={15} /> : <Play size={16} />}{' '}
            {busy
              ? 'Updating…'
              : running
                ? 'Stop Monitoring'
                : 'Start Monitoring'}
          </button>
        </div>
      </article>
      {!data.interfaces.some((i) => i.available) && (
        <p className="net-feedback">
          No network interface is currently available. Existing observations
          remain accessible.
        </p>
      )}
      {(stateError || streamError || problem) && (
        <div role="alert" className="net-error">
          {stateError || streamError || problem}{' '}
          {!preview && (
            <button onClick={() => setRetry((v) => v + 1)}>
              Refresh status
            </button>
          )}
        </div>
      )}
      <div className="net-metrics">
        <MonitorMetric
          icon={<Activity size={19} />}
          caption="Monitoring state"
          value={displayedState}
          detail={networkInterface?.name ?? 'Interface unavailable'}
        />
        <MonitorMetric
          icon={<Waypoints size={19} />}
          caption="Visible flows"
          value={count(visible.length)}
          detail={preview ? 'Sample records in view' : 'Records in view'}
        />
        <MonitorMetric
          icon={<Database size={19} />}
          caption="Packets"
          value={count(visible.reduce((sum, row) => sum + row.packets, 0))}
          detail="Across the visible flows"
        />
      </div>
      <div className="net-monitor-grid">
        <article className="net-panel">
          <div className="net-section-head">
            <div>
              <h2>Traffic timeline</h2>
              <p>
                {preview
                  ? 'Archived hourly totals'
                  : 'Hourly observation totals'}{' '}
                · UTC
              </p>
            </div>
            <Select label="Timeline range" value={range} onChange={setRange}>
              {[6, 12, 24].map((n) => (
                <option key={n} value={n}>
                  {n} hours
                </option>
              ))}
            </Select>
          </div>
          <ActivityBars data={timeline} />
        </article>
        <aside className="net-panel net-detections">
          <div className="net-section-head">
            <div>
              <h2>Recent detections</h2>
              <p>Incidents linked to visible flows</p>
            </div>
            <ScanLine size={19} />
          </div>
          {incidents.length ? (
            <ul className="net-linked-cases">
              {incidents.slice(0, 3).map((i) => (
                <li key={i.id}>
                  <Link to={'/app/incidents/' + encodeURIComponent(i.id)}>
                    {i.title}
                    <small>
                      {i.id} · {i.severity} · {hour(i.time)} UTC
                    </small>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="net-empty">No linked detections.</p>
          )}
        </aside>
      </div>
      <article className="net-panel">
        <div className="net-section-head">
          <div>
            <h2>Flow observations</h2>
            <p>
              {preview && sample.started
                ? 'Recorded sample · ' +
                  sample.count +
                  ' of ' +
                  sampleSequence.length +
                  ' observations loaded'
                : (preview ? 'Illustrative history' : 'Captured records') +
                  ' · ' +
                  formatTime(data.asOf)}
            </p>
          </div>
          {preview && running && sample.started && (
            <button
              className="net-secondary"
              onClick={() =>
                storeSample({
                  ...sample,
                  count: Math.min(sample.count + 1, sampleSequence.length),
                })
              }
              disabled={sample.count >= sampleSequence.length}
            >
              <StepForward size={16} />
              Next sample flow
            </button>
          )}
          {preview && !running && sample.started && (
            <button
              className="net-secondary"
              onClick={() =>
                storeSample({ interfaceId, count: 0, started: false })
              }
            >
              Show full history
            </button>
          )}
        </div>
        <div className="net-filter">
          <SearchBox
            value={search}
            onChange={setSearch}
            placeholder="Search addresses or flow IDs"
          />
          <Select label="Protocol" value={protocol} onChange={setProtocol}>
            <option value="">All protocols</option>
            {options.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </Select>
          <Select
            label="Observation source"
            value={source}
            onChange={setSource}
          >
            <option value="">All sources</option>
            {[
              'Live monitoring',
              'Virtual device',
              'Dataset replay',
              'Offline capture',
            ].map((p) => (
              <option key={p}>{p}</option>
            ))}
          </Select>
        </div>
        <div className="net-table-wrap">
          <table>
            <thead>
              <tr>
                {[
                  'Time (UTC)',
                  'Source → Destination',
                  'Protocol',
                  'Packets',
                  'Observation source',
                  'Incident',
                ].map((v) => (
                  <th key={v} scope="col">
                    {v}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visible.map((row) => (
                <tr key={row.id}>
                  <td>
                    {hour(row.time)}
                    <small>{date(row.time)}</small>
                  </td>
                  <td>
                    <code>{row.src}</code>
                    <small>
                      to <code>{row.dst}</code>
                    </small>
                  </td>
                  <td>{row.protocol}</td>
                  <td>{count(row.packets)}</td>
                  <td>{row.source}</td>
                  <td>
                    {row.incidentId ? (
                      <Link
                        to={
                          '/app/incidents/' + encodeURIComponent(row.incidentId)
                        }
                      >
                        {row.incidentId}
                      </Link>
                    ) : (
                      '—'
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!visible.length && (
          <p className="net-empty">No flows match this view.</p>
        )}
      </article>
    </section>
  )
}
