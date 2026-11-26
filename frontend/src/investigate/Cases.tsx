import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import {
  Activity,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  ClipboardList,
  Cpu,
  Download,
  Fingerprint,
  FlaskConical,
  Layers3,
  ListFilter,
  MessageSquare,
  Search,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react'
import { useWorkspace, useSession } from '../state'
import { exportIncident } from '../api/export'
import type {
  Incident,
  IncidentStatus,
  Note,
  Recommendation,
  Severity,
} from '../data/types'
import { ShapBars } from '../visuals'
import './cases.css'

const severities: Severity[] = ['Critical', 'High', 'Medium', 'Low']
const statuses: IncidentStatus[] = ['Open', 'Investigating', 'Resolved']
const dateFormat = new Intl.DateTimeFormat('en-GB', {
  month: 'short',
  day: '2-digit',
  timeZone: 'UTC',
})
const clockFormat = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'UTC',
})
function date(value: string, time = true) {
  const d = new Date(value)
  return Number.isNaN(d.getTime())
    ? 'Time unavailable'
    : dateFormat.format(d) +
        (time ? ' · ' + clockFormat.format(d) + ' UTC' : '')
}
const confidence = (n: number | null) =>
  n === null || !Number.isFinite(n)
    ? 'Unavailable'
    : (n * 100).toLocaleString('en-GB', { maximumFractionDigits: 1 }) + '%'
function matchesRange(time: string, window: string, anchor: string) {
  if (!window) return true
  const delta = new Date(anchor).getTime() - new Date(time).getTime()
  return delta >= 0 && delta <= Number(window) * 86400000
}
function SeverityTag({ value }: { value: Severity }) {
  return (
    <span className={'case-tag case-tag-' + value.toLowerCase()}>
      <span aria-hidden="true" className="case-level" />
      {value}
    </span>
  )
}
function StatusTag({ value }: { value: string }) {
  return (
    <span className="case-tag case-tag-status">
      {value === 'Resolved' || value === 'Applied' ? (
        <Check size={13} />
      ) : (
        <CircleDot size={12} />
      )}{' '}
      {value}
    </span>
  )
}
function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="case-empty">
      <ClipboardList size={23} />
      <span>{children}</span>
    </div>
  )
}
function Select({
  name,
  value,
  set,
  children,
}: {
  name: string
  value: string
  set: (v: string) => void
  children: ReactNode
}) {
  return (
    <label className="case-select">
      <span>{name}</span>
      <span className="case-select-input">
        <select
          aria-label={name}
          value={value}
          onChange={(e) => set(e.target.value)}
        >
          {children}
        </select>
        <ChevronDown size={13} />
      </span>
    </label>
  )
}
function Tabs({
  options,
  current,
  set,
  label,
}: {
  options: string[]
  current: string
  set: (v: string) => void
  label: string
}) {
  return (
    <div className="case-tabs" role="group" aria-label={label}>
      {options.map((item) => (
        <button
          key={item}
          aria-pressed={current === item}
          onClick={() => set(item)}
        >
          {item}
        </button>
      ))}
    </div>
  )
}
function EvidenceList({ items }: { items: string[] }) {
  return items.length ? (
    <ul className="case-evidence">
      {items.map((item, i) => (
        <li key={i}>{item}</li>
      ))}
    </ul>
  ) : (
    <p className="case-muted">No supporting evidence supplied.</p>
  )
}

export function Incidents() {
  const { data } = useWorkspace()
  const [params, setParams] = useSearchParams()
  const [tab, setTab] = useState('All incidents')
  const q = params.get('q') || '',
    severity = params.get('severity') || '',
    device = params.get('device') || '',
    status = params.get('status') || '',
    range = params.get('range') || ''
  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }
  const incidents = [...data.incidents].sort((a, b) =>
    b.time.localeCompare(a.time),
  )
  const devices = new Map(data.devices.map((item) => [item.id, item.name]))
  const filtered = incidents.filter(
    (item) =>
      (tab !== 'Active incidents' || item.status !== 'Resolved') &&
      (tab !== 'Recent detections' ||
        matchesRange(item.time, '1', data.asOf)) &&
      (!severity || item.severity === severity) &&
      (!status || item.status === status) &&
      (!device || item.deviceId === device) &&
      matchesRange(item.time, range, data.asOf) &&
      [item.title, item.id, devices.get(item.deviceId), item.source]
        .join(' ')
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  )
  return (
    <section className="cases">
      <header className="case-page-title">
        <div>
          <p className="case-kicker">
            <ShieldAlert size={15} /> INCIDENT MANAGEMENT
          </p>
          <h1>Threats &amp; Incidents</h1>
          <p>
            Follow a detection from its first signal to the evidence behind it.
          </p>
        </div>
      </header>
      <div className="case-stats">
        {[
          ['Detected', incidents.length, 'All incident records'],
          [
            'Awaiting triage',
            incidents.filter((x) => x.status === 'Open').length,
            'Open incidents',
          ],
          [
            'Investigating',
            incidents.filter((x) => x.status === 'Investigating').length,
            'Reviews in progress',
          ],
          [
            'Resolved',
            incidents.filter((x) => x.status === 'Resolved').length,
            'Completed reviews',
          ],
        ].map(([label, value, sub]) => (
          <div key={label} className="case-stat">
            <span>{label}</span>
            <strong>{value}</strong>
            <small>{sub}</small>
          </div>
        ))}
      </div>
      <div className="case-panel">
        <Tabs
          options={['All incidents', 'Active incidents', 'Recent detections']}
          current={tab}
          set={setTab}
          label="Incident view"
        />
        {tab === 'Recent detections' && (
          <p className="case-muted">
            Detections in the 24 hours ending {date(data.asOf)}.
          </p>
        )}
        <div className="case-filters">
          <label className="case-search">
            <Search size={16} />
            <input
              aria-label="Search incidents"
              placeholder="Search incidents or devices"
              value={q}
              onChange={(e) => update('q', e.target.value)}
            />
          </label>
          <Select
            name="Severity"
            value={severity}
            set={(v) => update('severity', v)}
          >
            <option value="">All severities</option>
            {severities.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </Select>
          <Select name="Device" value={device} set={(v) => update('device', v)}>
            <option value="">All devices</option>
            {data.devices.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </Select>
          <Select name="Status" value={status} set={(v) => update('status', v)}>
            <option value="">All statuses</option>
            {statuses.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </Select>
          <Select
            name="Detection date"
            value={range}
            set={(v) => update('range', v)}
          >
            <option value="">All dates</option>
            <option value="1">Last 24 hours</option>
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
          </Select>
        </div>
        <div className="case-count">
          <ListFilter size={15} /> {filtered.length}{' '}
          {filtered.length === 1 ? 'incident' : 'incidents'}
          {params.size > 0 && (
            <button
              className="case-linkbtn"
              onClick={() => setParams({}, { replace: true })}
            >
              Clear filters
            </button>
          )}
        </div>
        {filtered.length ? (
          <div
            className="case-table-scroll"
            tabIndex={0}
            aria-label="Incident records"
          >
            <table className="case-table">
              <thead>
                <tr>
                  <th>Classification</th>
                  <th>Severity</th>
                  <th>Device</th>
                  <th>Detected</th>
                  <th>Confidence</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <Link
                        className="case-table-link"
                        to={'/app/incidents/' + encodeURIComponent(row.id)}
                      >
                        {row.title}
                        <ChevronRight size={14} />
                      </Link>
                      <small className="case-id">{row.id}</small>
                    </td>
                    <td>
                      <SeverityTag value={row.severity} />
                    </td>
                    <td>{devices.get(row.deviceId) ?? row.deviceId}</td>
                    <td>{date(row.time)}</td>
                    <td>{confidence(row.confidence)}</td>
                    <td>
                      <StatusTag value={row.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty>No incidents match these filters.</Empty>
        )}
      </div>
    </section>
  )
}

type Decision = {
  title: string
  description: string
  label: string
  perform: () => Promise<void>
}
function Confirm({
  decision,
  close,
}: {
  decision: Decision
  close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const label = useId()
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  useEffect(() => {
    const dlg = ref.current
    dlg?.showModal()
    return () => dlg?.close()
  }, [])
  async function submit() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await decision.perform()
      close()
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : 'The request could not be completed.',
      )
      setBusy(false)
    }
  }
  return (
    <dialog
      className="case-dialog cases"
      ref={ref}
      aria-labelledby={label}
      aria-busy={busy}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
    >
      <div className="case-dialog-top">
        <span className="case-symbol">
          <ShieldCheck />
        </span>
        <button
          className="case-iconbtn"
          aria-label="Close confirmation"
          disabled={busy}
          onClick={close}
        >
          <X size={18} />
        </button>
      </div>
      <h2 id={label}>{decision.title}</h2>
      <p>{decision.description}</p>
      {error && (
        <p className="case-error" role="alert">
          {error}
        </p>
      )}
      <div className="case-actions">
        <button autoFocus className="case-btn" disabled={busy} onClick={close}>
          Cancel
        </button>
        <button
          className="case-btn case-primary"
          disabled={busy}
          onClick={submit}
        >
          {busy ? 'Saving…' : decision.label}
        </button>
      </div>
    </dialog>
  )
}
function Notes({
  items,
  onAdd,
  title,
}: {
  items: Note[]
  onAdd: (value: string) => void
  title: string
}) {
  const [text, setText] = useState('')
  function submit(e: FormEvent) {
    e.preventDefault()
    if (text.trim()) onAdd(text.trim())
  }
  useEffect(() => {
    setText('')
  }, [items.length])
  return (
    <div className="case-notes">
      <h3>
        <MessageSquare size={17} />
        {title}
      </h3>
      {items.map((note) => (
        <div key={note.id} className="case-note">
          <strong>{note.author}</strong>
          <small>{date(note.time)}</small>
          <p>{note.text}</p>
        </div>
      ))}
      {!items.length && <p className="case-muted">No notes recorded yet.</p>}
      <form onSubmit={submit}>
        <label>
          <span className="case-sr">{title} text</span>
          <textarea
            placeholder="Add context for the next reviewer…"
            maxLength={2000}
            rows={3}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </label>
        <button className="case-btn" disabled={!text.trim()}>
          Add note
        </button>
      </form>
    </div>
  )
}
function InvestigationView({ incident }: { incident: Incident }) {
  const { data, mutate } = useWorkspace(),
    { mode } = useSession()
  const [tab, setTab] = useState('Evidence'),
    [decision, setDecision] = useState<Decision | null>(null),
    [pdf, setPdf] = useState(false),
    [error, setError] = useState('')
  const device = data.devices.find((d) => d.id === incident.deviceId)
  const evidence = data.knowledge.filter((k) =>
    incident.knowledgeIds.includes(k.id),
  )
  const scope =
    mode === 'preview'
      ? 'This updates the sample record in this preview workspace.'
      : 'This updates the incident record on the connected backend.'
  const showStatus = (status: IncidentStatus) =>
    setDecision({
      title: 'Change incident status?',
      description:
        incident.id + ' will be marked ' + status.toLowerCase() + '. ' + scope,
      label: 'Confirm change',
      perform: () => mutate('incidentStatus', { id: incident.id, status }),
    })
  async function download() {
    setPdf(true)
    setError('')
    try {
      await exportIncident(incident, data, mode)
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Report export failed.')
    } finally {
      setPdf(false)
    }
  }
  return (
    <section className="cases">
      <Link className="case-back" to="/app/incidents">
        <ChevronLeft size={15} /> Incident register
      </Link>
      <div className="case-hero">
        <div className="case-hero-inner">
          <p className="case-kicker">
            <Fingerprint size={17} /> INCIDENT INVESTIGATION <span> / </span>
            {incident.id}
          </p>
          <h1>{incident.title}</h1>
          <p>{incident.summary}</p>
          <div className="case-tags">
            <SeverityTag value={incident.severity} />
            <StatusTag value={incident.status} />
            <span className="case-tag">{incident.source}</span>
          </div>
        </div>
        <div className="case-fingerprint" aria-hidden="true">
          <Fingerprint />
        </div>
      </div>
      <div className="case-actions">
        <Link
          className="case-btn case-primary"
          to={'/app/response?incident=' + encodeURIComponent(incident.id)}
        >
          <ShieldCheck size={16} />
          Review mitigation
        </Link>
        <button className="case-btn" disabled={pdf} onClick={download}>
          <Download size={16} />
          {pdf ? 'Preparing PDF…' : 'Export incident PDF'}
        </button>
        {incident.status === 'Open' && (
          <button
            className="case-btn"
            onClick={() => showStatus('Investigating')}
          >
            Mark investigating
          </button>
        )}
        {incident.status !== 'Resolved' && (
          <button className="case-btn" onClick={() => showStatus('Resolved')}>
            Mark resolved
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="case-error">
          {error}
        </p>
      )}
      <Tabs
        label="Investigation sections"
        options={[
          'Evidence',
          'Agent findings',
          'Threat knowledge',
          'Timeline & notes',
        ]}
        current={tab}
        set={setTab}
      />
      {tab === 'Evidence' && (
        <div className="case-grid">
          <article className="case-panel">
            <span className="case-kicker">
              <Layers3 size={16} /> MODEL EVIDENCE
            </span>
            <h2>Why this classification?</h2>
            <p className="case-muted">
              A positive contribution moves the model output toward the selected
              class. A negative contribution moves it away.
            </p>
            {incident.shapState === 'Available' && incident.shap.length ? (
              <>
                <ShapBars
                  values={incident.shap.map((x) => ({
                    label: x.feature,
                    value: x.value,
                  }))}
                />
                {incident.shapOutput && (
                  <p className="case-muted">{incident.shapOutput}</p>
                )}
                <details className="case-details">
                  <summary>Read the feature explanations</summary>
                  {incident.shap.map((x) => (
                    <p key={x.feature}>
                      <strong>{x.feature}. </strong>
                      {x.explanation}
                    </p>
                  ))}
                </details>
              </>
            ) : (
              <Empty>
                Feature explanation ·{' '}
                {incident.shapState === 'Available'
                  ? 'No values returned'
                  : incident.shapState}
              </Empty>
            )}
          </article>
          <article className="case-panel">
            <span className="case-kicker">
              <Cpu size={16} /> DETECTION RECORD
            </span>
            <h2>Classification details</h2>
            <dl className="case-dl">
              {[
                ['Device', device?.name ?? incident.deviceId],
                ['Device address', device?.ip ?? 'Unavailable'],
                ['Detected', date(incident.time)],
                ['Stage 1 · binary', incident.stage1],
                ['Stage 2 · class', incident.stage2],
                ['Class confidence', confidence(incident.confidence)],
                [
                  'Triage risk',
                  incident.risk === null
                    ? 'Unavailable'
                    : incident.risk + ' / 100',
                ],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
            <div className="case-callout">
              <strong>Prediction uncertainty</strong>
              <p>{incident.uncertainty}</p>
            </div>
          </article>
        </div>
      )}
      {tab === 'Agent findings' && (
        <article className="case-panel">
          <span className="case-kicker">
            <Activity size={16} /> EXECUTION TRACE
          </span>
          <h2>Agent findings</h2>
          {incident.agentRuns.length ? (
            incident.agentRuns.map((run) => (
              <details key={run.agentId} className="case-details">
                <summary>
                  {data.agents.find((a) => a.id === run.agentId)?.name ??
                    run.agentId}
                  <span>
                    {run.status} ·{' '}
                    {run.durationMs === null
                      ? 'No duration'
                      : run.durationMs + ' ms'}
                  </span>
                </summary>
                <p>{run.finding}</p>
                {run.error && <p className="case-error">{run.error}</p>}
                <EvidenceList items={run.evidence} />
              </details>
            ))
          ) : (
            <Empty>No agent runs are available for this incident.</Empty>
          )}
        </article>
      )}
      {tab === 'Threat knowledge' && (
        <article className="case-panel">
          <span className="case-kicker">
            <BookOpen size={16} /> RETRIEVED CONTEXT
          </span>
          <h2>Threat knowledge</h2>
          {evidence.length ? (
            evidence.map((k) => (
              <div key={k.id} className="case-knowledge">
                <small>{k.category}</small>
                <h3>{k.title}</h3>
                <p>{k.description}</p>
                <div className="case-callout">
                  <strong>Defensive recommendation</strong>
                  <p>{k.defense}</p>
                </div>
                {/^https?:\/\//i.test(k.url) ? (
                  <a href={k.url} target="_blank" rel="noreferrer">
                    {k.source}
                  </a>
                ) : (
                  <small>{k.source}</small>
                )}
              </div>
            ))
          ) : (
            <Empty>No retrieved references are attached.</Empty>
          )}
        </article>
      )}
      {tab === 'Timeline & notes' && (
        <div className="case-grid">
          <article className="case-panel">
            <span className="case-kicker">
              <Activity size={16} /> EVENT HISTORY
            </span>
            <h2>Investigation timeline</h2>
            {incident.timeline.length ? (
              <ol className="case-timeline">
                {incident.timeline.map((event, i) => (
                  <li key={i}>
                    <small>{date(event.time)}</small>
                    <strong>{event.title}</strong>
                    <p>{event.detail}</p>
                  </li>
                ))}
              </ol>
            ) : (
              <Empty>No events recorded.</Empty>
            )}
          </article>
          <article className="case-panel">
            <Notes
              title="Investigation notes"
              items={incident.notes}
              onAdd={(text) =>
                setDecision({
                  title: 'Save investigation note?',
                  description: scope,
                  label: 'Save note',
                  perform: () =>
                    mutate('incidentNote', { id: incident.id, text }),
                })
              }
            />
          </article>
        </div>
      )}
      {decision && (
        <Confirm decision={decision} close={() => setDecision(null)} />
      )}
    </section>
  )
}
export function Investigation() {
  const { id } = useParams()
  const { data } = useWorkspace()
  const { mode } = useSession()
  const [hydrated, setHydrated] = useState<Incident | null>(null)
  const item = data.incidents.find((i) => i.id === id)

  useEffect(() => {
    setHydrated(null)
    if (mode !== 'connected' || !item || item.shapState !== 'Pending') return
    let active = true
    void (async () => {
      try {
        const [{ rawFetch }, { normalizeKnowledge, normalizeSingleIncident }] =
          await Promise.all([
            import('../api/client'),
            import('../api/normalizers'),
          ])
        const [detail, traces] = await Promise.all([
          rawFetch(`/incidents/${encodeURIComponent(item.id)}`, {
            method: 'GET',
            operation: 'incidentDetail',
          }),
          rawFetch(`/incidents/${encodeURIComponent(item.id)}/traces`, {
            method: 'GET',
            operation: 'incidentTraces',
          }).catch(() => []),
        ])
        if (!active) return
        const byAttack = new Map(
          data.knowledge.map((k) => [k.title.split(' (')[0].toLowerCase(), k.id]),
        )
        const normalized = normalizeSingleIncident(
          {
            id: item.id,
            attack_type: item.stage2.split(' (')[0],
            source_ip: data.devices.find((d) => d.id === item.deviceId)?.ip || '',
            source: item.source,
            timestamp: item.time,
            risk_label: item.severity,
            risk_score: item.risk,
            confidence: item.confidence,
            status: item.status,
            mitigated: item.status === 'Resolved',
            evidence_summary: item.summary,
          },
          detail,
          traces,
          data.devices,
          byAttack.size ? byAttack : normalizeKnowledge({ entries: [] }).byAttack,
          data.knowledge,
        )
        if (active && normalized) setHydrated(normalized.incident)
      } catch {
        /* keep summary view */
      }
    })()
    return () => {
      active = false
    }
  }, [mode, item, data.devices, data.knowledge])

  const shown = hydrated ?? item
  return shown ? (
    <InvestigationView key={shown.id + ':' + shown.shapState} incident={shown} />
  ) : (
    <section className="cases case-panel">
      <h1>Incident unavailable</h1>
      <p>This record could not be found in the current workspace.</p>
      <Link to="/app/incidents">Back to incidents</Link>
    </section>
  )
}

type ResponseAction = 'approve' | 'reject' | 'execute' | 'rollback'
const actionLabels: Record<ResponseAction, string> = {
  approve: 'Approve',
  reject: 'Reject',
  execute: 'Execute authorized action',
  rollback: 'Rollback',
}
function ResponseDetail({
  item,
  incident,
  setDecision,
}: {
  item: Recommendation
  incident: Incident | undefined
  setDecision: (v: Decision) => void
}) {
  const { mutate } = useWorkspace(),
    { mode } = useSession()
  const actions: ResponseAction[] =
    item.status === 'Awaiting approval'
      ? ['approve', 'reject']
      : item.status === 'Approved' &&
          (mode === 'connected' || item.scope === 'Laboratory')
        ? ['execute']
        : item.status === 'Applied'
          ? ['rollback']
          : []
  const scopeText =
    mode === 'preview'
      ? 'This changes the local sample record. No device or network will be changed.'
      : item.scope === 'Laboratory'
        ? 'The backend will process this request within the authorized laboratory.'
        : 'The backend will process this request for the physical network. Verify the evidence and target before proceeding.'
  function confirm(action: ResponseAction) {
    setDecision({
      title: actionLabels[action] + '?',
      description: item.title + '. ' + scopeText,
      label: actionLabels[action],
      perform: () => mutate('responseAction', { id: item.id, action }),
    })
  }
  return (
    <article className="case-panel case-response-detail">
      <p className="case-kicker">
        <ShieldCheck size={16} /> RECOMMENDATION <span> / </span>
        {item.id}
      </p>
      <div className="case-tags">
        <StatusTag value={item.status} />
        <span className="case-tag">{item.category}</span>
      </div>
      <h2>{item.title}</h2>
      <div className="case-scope">
        <FlaskConical size={16} />
        {mode === 'preview' ? 'Preview simulation' : item.scope} ·{' '}
        {item.scope === 'Laboratory'
          ? 'Laboratory scope'
          : 'Physical network scope'}
        {item.requiresApproval ? ' · Approval required' : ''}
      </div>
      {incident && (
        <section className="case-response-section">
          <h3>What happened</h3>
          <Link to={'/app/incidents/' + encodeURIComponent(incident.id)}>
            {incident.id} · {incident.title}
          </Link>
          <p>{incident.summary}</p>
        </section>
      )}
      <section className="case-response-section">
        <h3>Why it matters</h3>
        <p>{item.reason}</p>
      </section>
      <section className="case-response-section">
        <h3>Supporting evidence</h3>
        <EvidenceList items={item.evidence} />
      </section>
      {actions.length > 0 && (
        <div className="case-actions">
          {actions.map((a, i) => (
            <button
              key={a}
              className={'case-btn ' + (i === 0 ? 'case-primary' : '')}
              onClick={() => confirm(a)}
            >
              {actionLabels[a]}
            </button>
          ))}
        </div>
      )}
      <Notes
        title="Response notes"
        items={item.notes}
        onAdd={(text) =>
          setDecision({
            title: 'Save response note?',
            description:
              mode === 'preview'
                ? 'This note will be saved to the local sample record.'
                : 'This note will be attached to the recommendation.',
            label: 'Save note',
            perform: () => mutate('responseNote', { id: item.id, text }),
          })
        }
      />
    </article>
  )
}
export function ResponseCenter() {
  const { data } = useWorkspace(),
    [params, setParams] = useSearchParams()
  const incident = params.get('incident') ?? '',
    selected = params.get('recommendation') ?? ''
  const [status, setStatus] = useState(''),
    [category, setCategory] = useState(''),
    [decision, setDecision] = useState<Decision | null>(null)
  const rows = data.recommendations.filter(
    (r) =>
      (!incident || r.incidentId === incident) &&
      (!status || r.status === status) &&
      (!category || r.category === category),
  )
  const active = rows.find((r) => r.id === selected) ?? rows[0]
  const changeIncident = (id: string) => {
    const next = new URLSearchParams()
    if (id) next.set('incident', id)
    setParams(next)
  }
  const selectRecommendation = (id: string) => {
    const next = new URLSearchParams(params)
    next.set('recommendation', id)
    setParams(next, { replace: true })
  }
  return (
    <section className="cases">
      <header className="case-page-title">
        <div>
          <p className="case-kicker">
            <ShieldCheck size={15} /> HUMAN APPROVAL
          </p>
          <h1>Response Center</h1>
          <p>Review the evidence and decide what happens next.</p>
        </div>
      </header>
      <div className="case-response-band">
        <div className="case-symbol">
          <ClipboardList size={24} />
        </div>
        <div>
          <strong>
            {
              data.recommendations.filter(
                (r) => r.status === 'Awaiting approval',
              ).length
            }{' '}
            awaiting approval
          </strong>
          <span>Recommendations across the workspace</span>
        </div>
        <ShieldCheck className="case-band-art" aria-hidden="true" />
      </div>
      <div className="case-filters">
        <Select name="Incident" value={incident} set={changeIncident}>
          <option value="">All incidents</option>
          {data.incidents.map((i) => (
            <option key={i.id} value={i.id}>
              {i.id} · {i.title}
            </option>
          ))}
        </Select>
        <Select name="Category" value={category} set={setCategory}>
          <option value="">All recommendations</option>
          {[
            'Immediate containment',
            'Investigation',
            'Recovery',
            'Prevention',
          ].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </Select>
        <Select name="Response status" value={status} set={setStatus}>
          <option value="">All statuses</option>
          {[
            'Awaiting approval',
            'Approved',
            'Rejected',
            'Applied',
            'Rolled back',
          ].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </Select>
      </div>
      {active ? (
        <div className="case-response-layout">
          <aside className="case-panel case-queue">
            <h2>Review queue</h2>
            {rows.map((r) => (
              <button
                key={r.id}
                aria-pressed={active.id === r.id}
                onClick={() => selectRecommendation(r.id)}
              >
                <small>
                  {r.incidentId} · {r.category}
                </small>
                <strong>{r.title}</strong>
                <span>{r.status}</span>
              </button>
            ))}
          </aside>
          <ResponseDetail
            key={active.id}
            item={active}
            incident={data.incidents.find((i) => i.id === active.incidentId)}
            setDecision={setDecision}
          />
        </div>
      ) : (
        <div className="case-panel">
          <Empty>No recommendations match this selection.</Empty>
        </div>
      )}
      {decision && (
        <Confirm decision={decision} close={() => setDecision(null)} />
      )}
    </section>
  )
}
