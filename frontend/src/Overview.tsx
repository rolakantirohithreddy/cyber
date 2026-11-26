import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity,
  CalendarDays,
  ChevronDown,
  Cpu,
  Database,
  HeartPulse,
  Layers3,
  Network,
  Radio,
  ScanLine,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
} from 'lucide-react'
import { useSession, useWorkspace } from './state'
import { ActivityBars, SeverityDonut } from './visuals'
import { count, date, hour, within } from './util'
import type { TrafficBucket } from './data/types'
function buckets(rows: TrafficBucket[], days: number) {
  const groups = new Map<
    string,
    { label: string; benign: number; threat: number }
  >()
  const hours = days === 1 ? 2 : 24
  for (const r of rows) {
    const period = new Date(
      Math.floor(Date.parse(r.time) / (hours * 3600000)) * hours * 3600000,
    ).toISOString()
    const g = groups.get(period) ?? {
      label: hours === 24 ? date(period) : hour(period),
      benign: 0,
      threat: 0,
    }
    g.benign += r.benign
    g.threat += r.threats
    groups.set(period, g)
  }
  return [...groups].sort(([a], [b]) => a.localeCompare(b)).map(([, v]) => v)
}
export default function Overview() {
  const { data: d } = useWorkspace(),
    { mode } = useSession(),
    [days, range] = useState(7),
    [tab, T] = useState('Activity')
  const incidents = d.incidents
      .filter((i) => within(i.time, d.asOf, days))
      .sort((a, b) => b.time.localeCompare(a.time)),
    traffic = d.traffic.filter((t) => within(t.time, d.asOf, days)),
    online = d.devices.filter((x) => x.status === 'Online').length
  const cards = [
    {
      label: 'Connected Devices',
      value: count(online),
      context: d.devices.length + ' inventoried devices',
      icon: Network,
      to: '/app/network',
      color: 'grape',
    },
    {
      label: 'Network Activity',
      value: count(traffic.reduce((s, t) => s + t.benign + t.threats, 0)),
      context: 'Flow observations in range',
      icon: Activity,
      to: '/app/monitoring',
      color: 'sea',
    },
    {
      label: 'Detected Threats',
      value: count(incidents.length),
      context:
        incidents.filter((i) => i.status !== 'Resolved').length +
        ' open or investigating',
      icon: TriangleAlert,
      to: '/app/incidents',
      color: 'apricot',
    },
    {
      label: 'System Health',
      value: d.vitals.backend,
      context:
        mode === 'preview'
          ? 'Illustrative system vitals'
          : 'Backend health status',
      icon: HeartPulse,
      to: '#vitals',
      color: 'sprout',
    },
  ]
  return (
    <section className="overview">
      <div className="ovhead">
        <div>
          <div className="kicker">
            <Layers3 size={15} /> SECURITY WORKSPACE
          </div>
          <h1>
            Security overview<span>.</span>
          </h1>
          <p>
            Your network activity, detections and system health in one place.
          </p>
        </div>
        <label className="range">
          <CalendarDays size={15} />
          <select
            aria-label="Overview date range"
            value={days}
            onChange={(e) => range(+e.target.value)}
          >
            <option value={1}>Last 24 hours</option>
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
          </select>
          <ChevronDown size={15} />
        </label>
      </div>
      <div className="metrics">
        {cards.map(({ label, value, context, icon: Icon, to, color }) => {
          const inner = (
            <>
              <span className="metriclabel">
                <Icon size={19} />
                {label}
              </span>
              <b>{value}</b>
              <small>{context}</small>
              <span className="metricrings" aria-hidden="true" />
            </>
          )
          return to.startsWith('#') ? (
            <button
              type="button"
              key={label}
              className={'metric ' + color}
              onClick={() => T('System vitals')}
            >
              {inner}
            </button>
          ) : (
            <Link key={label} to={to} className={'metric ' + color}>
              {inner}
            </Link>
          )
        })}
      </div>
      <div className="ovbanner">
        <div>
          <div className="banner-label">
            <Sparkles size={14} /> KRONOS INTELLIGENCE
          </div>
          <h2>
            Your network.
            <br />
            Under intelligent protection.
          </h2>
          <Link to="/app/incidents">View Threats</Link>
        </div>
        <div className="banner-art" aria-hidden="true" />
        <div className="banner-orbit" aria-hidden="true" />
      </div>
      <div className="ovtab" aria-label="Overview sections">
        {['Activity', 'System vitals'].map((x) => (
          <button
            type="button"
            aria-pressed={tab === x}
            key={x}
            onClick={() => T(x)}
          >
            {x}
          </button>
        ))}
      </div>
      {tab === 'Activity' ? (
        <>
          <div className="chartrow">
            <article className="panel">
              <div className="panelhead">
                <div>
                  <span className="cardcap">OBSERVATIONS</span>
                  <h2>Network activity</h2>
                </div>
                <span className="quiet-chip">
                  {days === 1 ? '2-hour bins' : 'Daily'} · UTC
                </span>
              </div>
              <ActivityBars data={buckets(traffic, days)} />
            </article>
            <article className="panel">
              <div className="panelhead">
                <div>
                  <span className="cardcap">TRIAGE</span>
                  <h2>Threat severity</h2>
                </div>
                <ShieldCheck size={19} />
              </div>
              <SeverityDonut
                data={['Critical', 'High', 'Medium', 'Low'].map((label) => ({
                  label,
                  value: incidents.filter((i) => i.severity === label).length,
                }))}
              />
            </article>
          </div>
          <article className="panel recent">
            <div className="panelhead">
              <div>
                <span className="cardcap">INCIDENT QUEUE</span>
                <h2>Recent detections</h2>
              </div>
              <Link className="textlink" to="/app/incidents">
                View all incidents
              </Link>
            </div>
            <div className="tablescroll">
              <table>
                <thead>
                  <tr>
                    {[
                      'Detection',
                      'Device',
                      'Severity',
                      'Detected (UTC)',
                      'Confidence',
                      'Status',
                    ].map((t) => (
                      <th key={t}>{t}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {incidents.slice(0, 5).map((i) => (
                    <tr key={i.id}>
                      <td>
                        <Link to={'/app/incidents/' + i.id}>
                          <b>{i.title}</b>
                          <small>{i.id}</small>
                        </Link>
                      </td>
                      <td>
                        {d.devices.find((v) => v.id === i.deviceId)?.name ||
                          i.deviceId}
                      </td>
                      <td>
                        <span className={'pill sev-' + i.severity}>
                          {i.severity}
                        </span>
                      </td>
                      <td>
                        {date(i.time)} · {hour(i.time)}
                      </td>
                      <td>
                        {i.confidence === null
                          ? 'Unavailable'
                          : (i.confidence * 100).toFixed(1) + '%'}
                      </td>
                      <td>{i.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!incidents.length && <p>No incidents in this period.</p>}
            </div>
          </article>
        </>
      ) : (
        <article className="panel">
          <div className="panelhead">
            <div>
              <span className="cardcap">RUNTIME STATUS</span>
              <h2>System vitals</h2>
            </div>
            <span className="quiet-chip">
              {mode === 'preview' ? 'Sample snapshot' : 'Backend snapshot'}
            </span>
          </div>
          <div className="vitals">
            {[
              [
                Cpu,
                'CPU',
                d.vitals.cpu == null ? 'Unavailable' : d.vitals.cpu + '%',
              ],
              [
                Database,
                'RAM',
                d.vitals.ram == null ? 'Unavailable' : d.vitals.ram + '%',
              ],
              [HeartPulse, 'Backend', d.vitals.backend],
              [Database, 'Database', d.vitals.database],
              [Layers3, 'Model readiness', d.vitals.model],
              [Radio, 'Monitoring', d.vitals.monitoring],
              [ScanLine, 'AI provider', d.vitals.provider],
            ].map(([I, k, v]) => {
              const Icon = I as typeof Cpu
              return (
                <div key={String(k)}>
                  <Icon />
                  <span>{String(k)}</span>
                  <strong>{String(v)}</strong>
                </div>
              )
            })}
          </div>
        </article>
      )}
    </section>
  )
}
