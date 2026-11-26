import { useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Activity,
  Archive,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  CircuitBoard,
  Clock,
  Cpu,
  Download,
  ExternalLink,
  FileCheck2,
  FileText,
  Fingerprint,
  GitBranch,
  Layers3,
  ListFilter,
  Search,
  ShieldCheck,
  Workflow,
} from 'lucide-react'
import { useSession, useWorkspace } from '../state'
import {
  exportIncident,
  exportSessionSummaryPdf,
  saveFile,
} from '../api/export'
import { AgentFlow } from '../visuals'
import { date, hour, message } from '../util'
import type { Agent, Incident, WorkspaceData } from '../data/types'
import './insights.css'

function TabStrip<T extends string>({
  items,
  value,
  change,
  label,
}: {
  items: readonly T[]
  value: T
  change: (tab: T) => void
  label: string
}) {
  return (
    <div className="ks-tabs" role="group" aria-label={label}>
      {items.map((item) => (
        <button
          key={item}
          type="button"
          aria-pressed={item === value}
          onClick={() => change(item)}
        >
          {item}
        </button>
      ))}
    </div>
  )
}

function AlertBox({ children }: { children: ReactNode }) {
  return (
    <div className="ks-empty">
      <Archive size={24} />
      <p>{children}</p>
    </div>
  )
}

function FieldList({ items }: { items: [string, string][] }) {
  return (
    <dl className="ks-fields">
      {items.map(([key, value]) => (
        <div key={key}>
          <dt>{key}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

function SearchField({
  value,
  change,
  label,
}: {
  value: string
  change: (v: string) => void
  label: string
}) {
  return (
    <label className="ks-search">
      <Search size={17} aria-hidden="true" />
      <input
        type="search"
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(e) => change(e.target.value)}
      />
    </label>
  )
}

function Agents({ data }: { data: WorkspaceData }) {
  const [incidentId, setIncident] = useState('')
  const [agentId, setAgent] = useState('')
  const incident =
    data.incidents.find((i) => i.id === incidentId) ?? data.incidents[0]
  const selected = data.agents.find((a) => a.id === agentId) ?? data.agents[0]
  const run = incident?.agentRuns.find((r) => r.agentId === selected?.id)
  const agentName = (id: string) =>
    data.agents.find((a) => a.id === id)?.name ?? id
  const nodes = data.agents.map((a: Agent) => ({
    id: a.id,
    label: a.name,
    dependsOn: a.dependsOn,
    status: incident?.agentRuns.find((r) => r.agentId === a.id)?.status,
  }))
  return (
    <div className="ks-flowgrid">
      <article className="ks-panel ks-workflow">
        <div className="ks-cardhead">
          <div className="ks-icon violet">
            <Workflow size={21} />
          </div>
          <div>
            <h2>Agent workflow</h2>
            <p>Choose a node to inspect its evidence.</p>
          </div>
        </div>
        {data.incidents.length > 0 && (
          <label className="ks-selectwide">
            <span>Investigation</span>
            <select
              value={incident?.id ?? ''}
              onChange={(e) => setIncident(e.target.value)}
            >
              {data.incidents.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.id} · {i.title}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="ks-graph">
          <AgentFlow
            agents={nodes}
            selectedId={selected?.id}
            onSelect={setAgent}
          />
        </div>
        {incident && (
          <div className="ks-graphfoot">
            <span>
              <Clock size={14} />
              {date(incident.time)} · {hour(incident.time)} UTC
            </span>
            <Link to={'/app/incidents/' + encodeURIComponent(incident.id)}>
              Open incident
            </Link>
          </div>
        )}
      </article>
      {selected && (
        <aside className="ks-panel ks-readout" aria-live="polite">
          <div className="ks-smallicon">
            <Fingerprint size={24} />
          </div>
          <p className="ks-kicker">Selected agent</p>
          <h2>{selected.name}</h2>
          <p>{selected.role}</p>
          <FieldList
            items={[
              ['Execution', run?.status ?? 'No trace received'],
              [
                'Duration',
                run?.durationMs == null
                  ? 'Unavailable'
                  : run.durationMs.toLocaleString() + ' ms',
              ],
              [
                'Depends on',
                selected.dependsOn.length
                  ? selected.dependsOn.map(agentName).join(', ')
                  : 'Initial observation',
              ],
            ]}
          />
          {run && (
            <>
              <h3>Finding</h3>
              <p>{run.finding || 'No finding supplied.'}</p>
              {run.evidence.length > 0 && (
                <>
                  <h3>Evidence</h3>
                  <div className="ks-chips">
                    {run.evidence.map((v, i) => (
                      <code key={i}>{v}</code>
                    ))}
                  </div>
                </>
              )}
              {run.error && (
                <p role="alert" className="ks-error">
                  {run.error}
                </p>
              )}
            </>
          )}
        </aside>
      )}
    </div>
  )
}

function Models({ data }: { data: WorkspaceData }) {
  if (!data.models.length)
    return <AlertBox>No model records are available.</AlertBox>
  return (
    <div className="ks-models">
      {data.models.map((model, index) => (
        <article className="ks-panel ks-model" key={model.id}>
          <div className={'ks-stage ' + (index % 2 ? 'mint' : 'violet')}>
            <div>
              <span>
                <Layers3 size={15} />
                {model.stage}
              </span>
              <h2>{model.name}</h2>
            </div>
            <div className="ks-chipart" aria-hidden="true">
              <i />
              <Cpu size={32} />
              <i />
            </div>
          </div>
          <div className="ks-modelbody">
            <p>{model.purpose}</p>
            <div className="ks-chips">
              <span>
                <CircuitBoard size={14} /> XGBoost
              </span>
              <span>{model.features} input features</span>
            </div>
            <FieldList
              items={[
                ['Dataset', model.dataset],
                ['Readiness', model.readiness],
                ['Model version', model.version ?? 'Not supplied'],
                [
                  'Evaluation',
                  model.evaluation ?? 'No verified metrics supplied',
                ],
                [
                  'Inference latency',
                  model.inferenceMs == null
                    ? 'Not supplied'
                    : model.inferenceMs + ' ms',
                ],
              ]}
            />
            <h3>Interpretation limit</h3>
            <p>{model.limitation}</p>
          </div>
        </article>
      ))}
    </div>
  )
}

function Knowledge({ data }: { data: WorkspaceData }) {
  const [query, setQuery] = useState(''),
    [category, setCategory] = useState('')
  const categories = [...new Set(data.knowledge.map((k) => k.category))]
  const rows = data.knowledge.filter(
    (k) =>
      (!category || k.category === category) &&
      [k.id, k.title, k.description, k.category, k.source, k.defense]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  )
  return (
    <div className="ks-panel">
      <div className="ks-cardhead">
        <div className="ks-icon mint">
          <BookOpen size={21} />
        </div>
        <div>
          <h2>Threat knowledge</h2>
          <p>
            Find an attack description, a defensive check and its reference.
          </p>
        </div>
      </div>
      <div className="ks-tools">
        <SearchField
          value={query}
          change={setQuery}
          label="Search threat knowledge"
        />
        <select
          aria-label="Knowledge category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </div>
      <div className="ks-knowledge">
        {rows.map((k) => (
          <article key={k.id}>
            <span className="ks-category">{k.category}</span>
            <h3>{k.title}</h3>
            <p>{k.description}</p>
            <div className="ks-advice">
              <ShieldCheck size={17} />
              <p>{k.defense}</p>
            </div>
            <a href={k.url} target="_blank" rel="noreferrer">
              {k.source} <ExternalLink size={13} />
            </a>
          </article>
        ))}
      </div>
      {rows.length === 0 && (
        <AlertBox>No knowledge entries match your search.</AlertBox>
      )}
    </div>
  )
}
const intelTabs = ['Agents', 'Models', 'Threat Knowledge'] as const
export function Intelligence() {
  const { data } = useWorkspace()
  const [params, setParams] = useSearchParams()
  const tab =
    intelTabs.find(
      (t) => t.toLowerCase() === params.get('tab')?.toLowerCase(),
    ) ?? 'Agents'
  return (
    <section className="ks">
      <header className="ks-title">
        <div>
          <p className="ks-kicker">
            <GitBranch size={15} /> Intelligence workspace
          </p>
          <h1>AI Intelligence</h1>
          <p>
            Trace each agent’s reasoning, inspect the models and explore threat
            knowledge.
          </p>
        </div>
      </header>
      <TabStrip
        items={intelTabs}
        value={tab}
        change={(t) => setParams({ tab: t.toLowerCase() }, { replace: true })}
        label="Intelligence views"
      />
      {tab === 'Agents' ? (
        <Agents data={data} />
      ) : tab === 'Models' ? (
        <Models data={data} />
      ) : (
        <Knowledge data={data} />
      )}
    </section>
  )
}

type ReportTab =
  | 'Incident History'
  | 'Security Reports'
  | 'Activity Logs'
  | 'Response History'
  | 'Audit Logs'
const reportTabs: readonly ReportTab[] = [
  'Incident History',
  'Security Reports',
  'Activity Logs',
  'Response History',
  'Audit Logs',
]
interface HistoryRow {
  id: string
  title: string
  time: string
  subject: string
  kind: string
  incident?: Incident
}
function logText(text: string): string {
  const sensitive =
    /\b(?:password|otp|access[ _-]?token|refresh[ _-]?token|api[ _-]?key|bearer|authorization|secret|smtp[ _-]?pass)\b\s*(?:[:=]|\s+\S{4,})/i
  return sensitive.test(text) ||
    /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/.test(text)
    ? 'Sensitive event details withheld'
    : text
}
function historyRows(data: WorkspaceData, tab: ReportTab): HistoryRow[] {
  const incidents = new Map(data.incidents.map((i) => [i.id, i]))
  const deviceNames = new Map(data.devices.map((d) => [d.id, d.name]))
  switch (tab) {
    case 'Incident History':
      return data.incidents.map((i) => ({
        id: i.id,
        title: i.title,
        time: i.time,
        subject: deviceNames.get(i.deviceId) ?? i.deviceId,
        kind: i.status,
        incident: i,
      }))
    case 'Security Reports':
      return data.reports.map((r) => ({
        id: r.id,
        title: r.title,
        time: r.time,
        subject: r.incidentId,
        kind: 'Incident report',
        incident: incidents.get(r.incidentId),
      }))
    default: {
      const kind =
        tab === 'Audit Logs'
          ? 'Audit'
          : tab === 'Response History'
            ? 'Response'
            : 'Activity'
      return data.logs
        .filter((l) => l.kind === kind)
        .map((l) => ({
          id: l.id,
          title: logText(l.message),
          time: l.time,
          subject: logText(l.actor),
          kind: l.kind,
          incident: l.incidentId ? incidents.get(l.incidentId) : undefined,
        }))
    }
  }
}

function csvCell(text: string): string {
  const safe =
    /^[\s]*[=@+\-]/.test(text) || /^[\t\r\n]/.test(text) ? "'" + text : text
  return '"' + safe.replace(/"/g, '""') + '"'
}
function exportRows(rows: HistoryRow[], tab: ReportTab, mode: string) {
  const values = [
    [
      'Workspace',
      'Record',
      'Description',
      'UTC timestamp',
      'Device, incident or actor',
      'Type or status',
      'Incident',
    ],
    ...rows.map((r) => [
      mode,
      r.id,
      r.title,
      r.time,
      r.subject,
      r.kind,
      r.incident?.id ?? '',
    ]),
  ]
  const content =
    '\ufeff' + values.map((row) => row.map(csvCell).join(',')).join('\r\n')
  saveFile(
    new Blob([content], { type: 'text/csv;charset=utf-8;' }),
    'kronos-' + mode + '-' + tab.toLowerCase().replace(/ /g, '-') + '.csv',
  )
}

const pageSize = 6
export function Reports() {
  const { data } = useWorkspace()
  const { mode, user } = useSession()
  const [params, setParams] = useSearchParams()
  const tabs = reportTabs.filter(
    (t) => t !== 'Audit Logs' || user?.role === 'admin',
  )
  const tab =
    tabs.find((t) => t.toLowerCase() === params.get('tab')?.toLowerCase()) ??
    'Incident History'
  const [query, setQuery] = useState(''),
    [from, setFrom] = useState(''),
    [to, setTo] = useState(''),
    [kind, setKind] = useState(''),
    [page, setPage] = useState(0)
  const [busy, setBusy] = useState(''),
    [error, setError] = useState('')
  const rows = historyRows(data, tab).sort(
    (a, b) => Date.parse(b.time) - Date.parse(a.time),
  )
  const kinds = [...new Set(rows.map((r) => r.kind))]
  const filtered = rows.filter((r) => {
    const day = new Date(r.time).toISOString().slice(0, 10)
    return (
      (!from || day >= from) &&
      (!to || day <= to) &&
      (!kind || r.kind === kind) &&
      [r.id, r.title, r.subject, r.kind, r.incident?.id]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase())
    )
  })
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize)),
    actualPage = Math.min(page, pageCount - 1)
  const visible = filtered.slice(
    actualPage * pageSize,
    (actualPage + 1) * pageSize,
  )
  function switchTab(value: ReportTab) {
    setParams({ tab: value.toLowerCase() }, { replace: true })
    setKind('')
    setPage(0)
    setQuery('')
    setError('')
  }
  function reset() {
    setKind('')
    setQuery('')
    setFrom('')
    setTo('')
    setPage(0)
  }
  async function download(incident: Incident) {
    if (busy) return
    setBusy(incident.id)
    setError('')
    try {
      await exportIncident(incident, data, mode)
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy('')
    }
  }
  const isIncident = tab === 'Incident History',
    isReport = tab === 'Security Reports'
  return (
    <section className="ks">
      <header className="ks-title">
        <div>
          <p className="ks-kicker">
            <Archive size={15} /> Security archive
          </p>
          <h1>Reports &amp; History</h1>
          <p>
            Review past decisions, open supporting incidents and download the
            evidence.
          </p>
        </div>
      </header>
      <div className="ks-archive-summary">
        {[
          {
            icon: Fingerprint,
            value: data.incidents.length,
            label: 'Incident records',
            tone: 'violet',
          },
          {
            icon: FileCheck2,
            value: data.reports.length,
            label: 'Security reports',
            tone: 'mint',
          },
          {
            icon: Activity,
            value: data.logs.filter((l) => l.kind === 'Response').length,
            label: 'Response events',
            tone: 'peach',
          },
        ].map(({ icon: Icon, value, label, tone }) => (
          <div key={label}>
            <span className={'ks-icon ' + tone}>
              <Icon size={20} />
            </span>
            <div>
              <strong>{value}</strong>
              <span>{label}</span>
            </div>
          </div>
        ))}
      </div>
      <TabStrip
        items={tabs}
        value={tab}
        change={switchTab}
        label="Archive views"
      />
      <article className="ks-panel ks-archive">
        <div className="ks-cardhead">
          <div className="ks-icon violet">
            {isReport ? <FileText size={20} /> : <ListFilter size={20} />}
          </div>
          <div>
            <h2>{tab}</h2>
            <p>
              {isReport
                ? 'Download individual incident PDFs.'
                : 'Search records by identifier, name or event detail.'}
            </p>
          </div>
          <div className="ks-rowactions">
            {mode === 'connected' && (
              <button
                className="ks-btn"
                disabled={busy === 'summary'}
                onClick={async () => {
                  if (busy) return
                  setBusy('summary')
                  setError('')
                  try {
                    await exportSessionSummaryPdf()
                  } catch (e) {
                    setError(message(e))
                  } finally {
                    setBusy('')
                  }
                }}
              >
                <Download size={15} />
                {busy === 'summary' ? 'Preparing PDF…' : 'Session PDF'}
              </button>
            )}
            <button
              className="ks-btn ks-csv"
              disabled={!filtered.length}
              onClick={() => exportRows(filtered, tab, mode)}
            >
              <Download size={15} />
              Export CSV
            </button>
          </div>
        </div>
        <div className="ks-tools ks-filterbar">
          <SearchField
            value={query}
            change={(v) => {
              setQuery(v)
              setPage(0)
            }}
            label="Search records"
          />
          {kinds.length > 1 && (
            <label>
              <span>{isIncident ? 'Status' : 'Category'}</span>
              <select
                value={kind}
                onChange={(e) => {
                  setKind(e.target.value)
                  setPage(0)
                }}
              >
                <option value="">All</option>
                {kinds.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
          )}
          <label>
            <span>From · UTC</span>
            <input
              type="date"
              value={from}
              max={to || undefined}
              onChange={(e) => {
                setFrom(e.target.value)
                setPage(0)
              }}
            />
          </label>
          <label>
            <span>To · UTC</span>
            <input
              type="date"
              value={to}
              min={from || undefined}
              onChange={(e) => {
                setTo(e.target.value)
                setPage(0)
              }}
            />
          </label>
        </div>
        {from && to && from > to && (
          <p role="alert" className="ks-error">
            Choose an end date on or after the start date.
          </p>
        )}
        {(query || from || to || kind) && (
          <button className="ks-clear" onClick={reset}>
            Clear filters
          </button>
        )}
        {error && (
          <p role="alert" className="ks-error">
            {error}
          </p>
        )}
        {visible.length ? (
          <div
            className="ks-tablebox"
            role="region"
            aria-label={tab + ' records'}
            tabIndex={0}
          >
            <table>
              <thead>
                <tr>
                  <th>
                    {isReport ? 'Report' : isIncident ? 'Incident' : 'Event'}
                  </th>
                  <th>
                    {isIncident ? 'Device' : isReport ? 'Incident' : 'Actor'}
                  </th>
                  <th>{isIncident ? 'Status' : 'Type'}</th>
                  <th>Time · UTC</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <strong>{r.title}</strong>
                      <code>{r.id}</code>
                    </td>
                    <td>{r.subject}</td>
                    <td>
                      <span className="ks-kind">{r.kind}</span>
                    </td>
                    <td>
                      <time dateTime={r.time}>
                        {date(r.time)} · {hour(r.time)}
                      </time>
                    </td>
                    <td>
                      {r.incident ? (
                        <div className="ks-rowactions">
                          <Link
                            to={
                              '/app/incidents/' +
                              encodeURIComponent(r.incident.id)
                            }
                          >
                            View incident
                          </Link>
                          {isReport && (
                            <button
                              disabled={!!busy}
                              onClick={() => void download(r.incident!)}
                              aria-label={'Download PDF for ' + r.id}
                            >
                              <Download size={14} />
                              {busy === r.incident.id ? 'Preparing…' : 'PDF'}
                            </button>
                          )}
                        </div>
                      ) : (
                        'No linked incident'
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <AlertBox>No records match this view.</AlertBox>
        )}
        <footer className="ks-pages">
          <span>
            {filtered.length
              ? actualPage * pageSize +
                1 +
                '–' +
                (actualPage * pageSize + visible.length) +
                ' of ' +
                filtered.length +
                ' records'
              : '0 records'}
          </span>
          <div>
            <button
              aria-label="Previous page"
              disabled={actualPage === 0}
              onClick={() => setPage(actualPage - 1)}
            >
              <ChevronLeft size={16} />
            </button>
            <span>
              {actualPage + 1} / {pageCount}
            </span>
            <button
              aria-label="Next page"
              disabled={actualPage + 1 >= pageCount}
              onClick={() => setPage(actualPage + 1)}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </footer>
      </article>
    </section>
  )
}
