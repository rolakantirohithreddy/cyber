import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import {
  Activity,
  Bell,
  Bot,
  Check,
  ChevronRight,
  CircleUserRound,
  FlaskConical,
  History,
  KeyRound,
  ListFilter,
  MessageCircle,
  Moon,
  Palette,
  Plus,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  X,
} from 'lucide-react'
import { marked } from 'marked'
import DOMPurify from 'dompurify'
import { canLab, useSession, useWorkspace } from '../state'
import { request } from '../api/client'
import { mappings } from '../api/mappings'
import { asArray, asRecord, str } from '../api/normalizers'
import { date, hour, message, readLocal, saveLocal } from '../util'
import type { Incident, WorkspaceData } from '../data/types'
import './personal.css'

type Preferences = {
  displayName: string
  noticeFilter: 'all' | 'unread'
  preferredInterface: string
  assistantSuggestions: boolean
}
const preferencesEvent = 'prism:preferences-change'

export function usePersonalPreferences(): Preferences {
  const { mode, user } = useSession()
  const [, rerender] = useState(0)
  const key = 'preferences:' + mode + ':' + (user?.id || '')
  useEffect(() => {
    function notify() {
      rerender((n) => n + 1)
    }
    const storage = (e: StorageEvent) => {
      if (!e.key || e.key === 'prism:' + key) notify()
    }
    window.addEventListener(preferencesEvent, notify)
    window.addEventListener('storage', storage)
    return () => {
      window.removeEventListener(preferencesEvent, notify)
      window.removeEventListener('storage', storage)
    }
  }, [key])
  const saved = readLocal<Partial<Preferences> | null>(key, null)
  return {
    displayName:
      typeof saved?.displayName === 'string' ? saved.displayName : '',
    noticeFilter: saved?.noticeFilter === 'unread' ? 'unread' : 'all',
    preferredInterface:
      typeof saved?.preferredInterface === 'string'
        ? saved.preferredInterface
        : '',
    assistantSuggestions: saved?.assistantSuggestions !== false,
  }
}

type PrefTab =
  | 'Appearance'
  | 'Profile'
  | 'Account Security'
  | 'Notifications'
  | 'Monitoring Preferences'
  | 'Administration'
const tabIcons = {
  Appearance: Palette,
  Profile: CircleUserRound,
  'Account Security': KeyRound,
  Notifications: Bell,
  'Monitoring Preferences': Activity,
  Administration: ShieldCheck,
}
const toTabId = (value: string) => value.toLowerCase().replace(/ /g, '-')

function PreferenceRow({
  title,
  children,
  description,
}: {
  title: string
  children: ReactNode
  description?: string
}) {
  return (
    <div className="pe-row">
      <div>
        <strong>{title}</strong>
        {description && <p>{description}</p>}
      </div>
      <div className="pe-control">{children}</div>
    </div>
  )
}

function ThemeSample({
  dark,
  selected,
  onClick,
}: {
  dark?: boolean
  selected: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={
        'pe-swatch' + (dark ? ' night' : '') + (selected ? ' chosen' : '')
      }
      onClick={onClick}
    >
      <span className="pe-mini" aria-hidden="true">
        <i className="pe-mini-side" />
        <i className="pe-mini-line" />
        <i className="pe-mini-color" />
        <i className="pe-mini-chart" />
      </span>
      <span className="pe-swatch-name">
        {dark ? <Moon size={16} /> : <Sun size={16} />}{' '}
        {dark ? 'Dark KRONOS' : 'Light KRONOS'}
        {selected && <Check size={16} />}
      </span>
    </button>
  )
}

export function Settings() {
  const { mode, user } = useSession()
  return <SettingsPane key={mode + ':' + user?.id} />
}

function SettingsPane() {
  const { mode, user, theme, setTheme, refresh } = useSession()
  const { data } = useWorkspace()
  const prefs = usePersonalPreferences()
  const [params, setParams] = useSearchParams()
  const [alias, setAlias] = useState(prefs.displayName || user?.name || '')
  const [feedback, setFeedback] = useState('')
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)

  // Connected user settings (/user/settings)
  const [emailAlerts, setEmailAlerts] = useState(true)
  const [riskThreshold, setRiskThreshold] = useState<'Medium' | 'High' | 'Critical'>('Medium')
  const [flowWindow, setFlowWindow] = useState(5)

  // Connected admin settings (/system/settings)
  const [adminLabEnabled, setAdminLabEnabled] = useState(Boolean(user?.labEnabled))
  const [hostMitigationEnabled, setHostMitigationEnabled] = useState(false)

  // Connected Change Password form (/auth/change-password)
  const [curPw, setCurPw] = useState('')
  const [newPw, setNewPw] = useState('')
  const [confPw, setConfPw] = useState('')

  const preview = mode === 'preview'
  const labAccess = canLab(user)
  const tabs = (Object.keys(tabIcons) as PrefTab[]).filter(
    (t) => t !== 'Administration' || user?.role === 'admin' || labAccess,
  )
  const active =
    tabs.find((t) => toTabId(t) === params.get('tab')) ?? 'Appearance'
  const CurrentIcon = tabIcons[active]
  const availableNotices = data.notices.filter(
    (n) => prefs.noticeFilter === 'all' || !n.read,
  )
  const scope = 'preferences:' + mode + ':' + (user?.id || '')

  useEffect(() => {
    if (preview) return
    let activeMount = true
    void request<Record<string, unknown>>('getPreferences')
      .then((res) => {
        if (!activeMount || !res) return
        setEmailAlerts(Boolean(res.email_alerts_critical))
        const rt = str(res.risk_threshold)
        if (rt === 'Medium' || rt === 'High' || rt === 'Critical')
          setRiskThreshold(rt)
        if (typeof res.flow_window_seconds === 'number')
          setFlowWindow(res.flow_window_seconds)
      })
      .catch(() => {})
    if (user?.role === 'admin') {
      void request<Record<string, unknown>>('adminSettings')
        .then((res) => {
          if (!activeMount || !res) return
          setAdminLabEnabled(Boolean(res.lab_enabled))
          setHostMitigationEnabled(Boolean(res.host_mitigation_enabled))
        })
        .catch(() => {})
    }
    return () => {
      activeMount = false
    }
  }, [preview, user?.role])

  async function persist(update: Partial<Preferences>) {
    if (busy) return
    setFeedback('')
    setFailed(false)
    setBusy(true)
    try {
      const next = { ...prefs, ...update }
      if (update.displayName !== undefined && !preview && mappings.profile) {
        await request('profile', { name: update.displayName })
        await refresh()
      }
      saveLocal(scope, next)
      window.dispatchEvent(new Event(preferencesEvent))
      setFeedback('Preferences saved.')
    } catch (e) {
      setFailed(true)
      setFeedback(message(e))
    } finally {
      setBusy(false)
    }
  }

  async function saveBackendSettings(patch: {
    email_alerts_critical?: boolean
    flow_window_seconds?: number
    risk_threshold?: 'Medium' | 'High' | 'Critical'
  }) {
    if (busy || preview) return
    setFeedback('')
    setFailed(false)
    setBusy(true)
    try {
      const res = await request<Record<string, unknown>>('preferences', {
        email_alerts_critical: patch.email_alerts_critical ?? emailAlerts,
        flow_window_seconds: patch.flow_window_seconds ?? flowWindow,
        risk_threshold: patch.risk_threshold ?? riskThreshold,
      })
      setEmailAlerts(Boolean(res?.email_alerts_critical ?? emailAlerts))
      const rt = str(res?.risk_threshold ?? riskThreshold)
      if (rt === 'Medium' || rt === 'High' || rt === 'Critical')
        setRiskThreshold(rt)
      if (typeof res?.flow_window_seconds === 'number')
        setFlowWindow(res.flow_window_seconds)
      setFeedback('Backend monitoring & alert settings updated.')
    } catch (e) {
      setFailed(true)
      setFeedback(message(e))
    } finally {
      setBusy(false)
    }
  }

  async function submitPasswordChange(e: FormEvent) {
    e.preventDefault()
    if (busy || preview) return
    setFeedback('')
    setFailed(false)
    if (!curPw || newPw.length < 8 || newPw !== confPw) {
      setFailed(true)
      setFeedback('Provide your current password and a matching new password (minimum 8 characters).')
      return
    }
    setBusy(true)
    try {
      await request('changePassword', {
        currentPassword: curPw,
        newPassword: newPw,
        confirmPassword: confPw,
      })
      setCurPw('')
      setNewPw('')
      setConfPw('')
      setFeedback('Password updated successfully.')
    } catch (err) {
      setFailed(true)
      setFeedback(message(err))
    } finally {
      setBusy(false)
    }
  }

  async function toggleAdminLab(nextVal: boolean) {
    if (busy || preview || user?.role !== 'admin') return
    setBusy(true)
    setFeedback('')
    setFailed(false)
    try {
      const res = await request<Record<string, unknown>>('updateAdminSettings', {
        lab_enabled: nextVal,
      })
      setAdminLabEnabled(Boolean(res?.lab_enabled))
      await refresh()
      setFeedback(
        nextVal
          ? 'Developer Tools & Virtual Camera Lab enabled for authorized operators.'
          : 'Developer Tools disabled across operator sessions.',
      )
    } catch (err) {
      setFailed(true)
      setFeedback(message(err))
    } finally {
      setBusy(false)
    }
  }

  const descriptions: Record<PrefTab, string> = {
    Appearance: 'Choose a color palette for this browser.',
    Profile: 'Manage the name shown in your workspace.',
    'Account Security': 'Manage password security and session authentication.',
    Notifications: 'Configure email alert thresholds and notification display.',
    'Monitoring Preferences':
      'Configure default flow aggregation windows and preferred network interface.',
    Administration:
      'Review role permissions and manage global Developer Tools availability.',
  }

  return (
    <section className="pers pe-settings">
      <header className="pe-title">
        <div className="pe-kicker">
          <SlidersHorizontal size={15} />
          WORKSPACE PREFERENCES
        </div>
        <h1>Settings</h1>
        <p>Make KRONOS work the way you do.</p>
      </header>
      <nav className="pe-tabs" aria-label="Settings sections">
        {tabs.map((tab) => {
          const Icon = tabIcons[tab]
          return (
            <button
              key={tab}
              aria-current={active === tab ? 'page' : undefined}
              onClick={() => {
                setParams({ tab: toTabId(tab) })
                setFeedback('')
              }}
            >
              <Icon size={16} />
              {tab}
            </button>
          )
        })}
      </nav>
      <article className="pe-card">
        <header className="pe-card-head">
          <div className="pe-icon">
            <CurrentIcon size={23} />
          </div>
          <div>
            <h2>{active}</h2>
            <p>{descriptions[active]}</p>
          </div>
        </header>
        {active === 'Appearance' && (
          <>
            <div className="pe-samples">
              <ThemeSample
                selected={theme === 'light'}
                onClick={() => setTheme('light')}
              />
              <ThemeSample
                dark
                selected={theme === 'dark'}
                onClick={() => setTheme('dark')}
              />
            </div>
            <PreferenceRow
              title="Assistant suggestions"
              description="Show quick questions when you open a new conversation."
            >
              <button
                className="pe-toggle"
                role="switch"
                aria-checked={prefs.assistantSuggestions}
                aria-label="Assistant suggestions"
                disabled={busy}
                onClick={() =>
                  void persist({
                    assistantSuggestions: !prefs.assistantSuggestions,
                  })
                }
              >
                <span />
              </button>
            </PreferenceRow>
          </>
        )}
        {active === 'Profile' && (
          <>
            <div className="pe-profile">
              <span>
                {(prefs.displayName || user?.name || 'K')
                  .slice(0, 1)
                  .toUpperCase()}
              </span>
              <div>
                <strong>{prefs.displayName || user?.name}</strong>
                <p>{user?.email || 'Email unavailable'}</p>
              </div>
            </div>
            <form
              className="pe-profile-form"
              onSubmit={(e) => {
                e.preventDefault()
                if (alias.trim()) void persist({ displayName: alias.trim() })
              }}
            >
              <label htmlFor="pe-name">Display name</label>
              <input
                id="pe-name"
                value={alias}
                onChange={(e) => setAlias(e.target.value)}
                maxLength={80}
                required
                autoComplete="off"
              />
              <p>Changes are submitted to your KRONOS account profile.</p>
              <button
                type="submit"
                className="pe-primary"
                disabled={busy || !alias.trim()}
              >
                Save profile
              </button>
            </form>
          </>
        )}
        {active === 'Account Security' && (
          <>
            <PreferenceRow
              title="Session"
              description="Your authenticated session uses signed JWT Bearer tokens."
            >
              <span className="pe-chip">
                <ShieldCheck size={14} />
                Connected session
              </span>
            </PreferenceRow>
            <PreferenceRow
              title="Account recovery"
              description="Open the email recovery flow to request a password reset."
            >
              <Link className="pe-link" to="/forgot-password">
                Recover password
              </Link>
            </PreferenceRow>
            {!preview && (
              <form className="pe-subform" onSubmit={(e) => void submitPasswordChange(e)}>
                <h3>Change password</h3>
                <label htmlFor="pe-cur-pw">Current password</label>
                <input
                  id="pe-cur-pw"
                  type="password"
                  value={curPw}
                  onChange={(e) => setCurPw(e.target.value)}
                  autoComplete="current-password"
                  required
                />
                <label htmlFor="pe-new-pw">New password</label>
                <input
                  id="pe-new-pw"
                  type="password"
                  value={newPw}
                  onChange={(e) => setNewPw(e.target.value)}
                  autoComplete="new-password"
                  required
                />
                <label htmlFor="pe-conf-pw">Confirm new password</label>
                <input
                  id="pe-conf-pw"
                  type="password"
                  value={confPw}
                  onChange={(e) => setConfPw(e.target.value)}
                  autoComplete="new-password"
                  required
                />
                <button type="submit" className="pe-primary" disabled={busy}>
                  Update password
                </button>
              </form>
            )}
          </>
        )}
        {active === 'Notifications' && (
          <>
            {!preview && (
              <>
                <PreferenceRow
                  title="Critical email alerts"
                  description="Send alert dispatches via SMTP when high-severity incidents trigger."
                >
                  <button
                    className="pe-toggle"
                    role="switch"
                    aria-checked={emailAlerts}
                    aria-label="Critical email alerts"
                    disabled={busy}
                    onClick={() =>
                      void saveBackendSettings({
                        email_alerts_critical: !emailAlerts,
                      })
                    }
                  >
                    <span />
                  </button>
                </PreferenceRow>
                <PreferenceRow
                  title="Alert risk threshold"
                  description="Minimum severity required to dispatch user alert notifications."
                >
                  <select
                    aria-label="Alert risk threshold"
                    disabled={busy}
                    value={riskThreshold}
                    onChange={(e) => {
                      const val = e.target.value as 'Medium' | 'High' | 'Critical'
                      setRiskThreshold(val)
                      void saveBackendSettings({ risk_threshold: val })
                    }}
                  >
                    <option value="Medium">Medium</option>
                    <option value="High">High</option>
                    <option value="Critical">Critical</option>
                  </select>
                </PreferenceRow>
              </>
            )}
            <PreferenceRow
              title="Default view"
              description="Filter which workspace updates appear below."
            >
              <select
                aria-label="Default notification view"
                disabled={busy}
                value={prefs.noticeFilter}
                onChange={(e) =>
                  void persist({
                    noticeFilter:
                      e.target.value === 'unread' ? 'unread' : 'all',
                  })
                }
              >
                <option value="all">All notifications</option>
                <option value="unread">Unread only</option>
              </select>
            </PreferenceRow>
            <div className="pe-notice-list">
              {availableNotices.length ? (
                availableNotices.slice(0, 5).map((n) => (
                  <div key={n.id}>
                    <Bell size={15} />
                    <div>
                      <strong>{n.title}</strong>
                      <p>{n.detail}</p>
                      {n.incidentId && (
                        <Link
                          to={
                            '/app/incidents/' + encodeURIComponent(n.incidentId)
                          }
                        >
                          View incident
                        </Link>
                      )}
                    </div>
                  </div>
                ))
              ) : (
                <p>No updates match this view.</p>
              )}
            </div>
          </>
        )}
        {active === 'Monitoring Preferences' && (
          <>
            {!preview && (
              <PreferenceRow
                title="Flow aggregation window"
                description="Capture analysis cycle window duration in seconds."
              >
                <select
                  aria-label="Flow aggregation window"
                  disabled={busy}
                  value={flowWindow}
                  onChange={(e) => {
                    const next = Number(e.target.value)
                    setFlowWindow(next)
                    void saveBackendSettings({ flow_window_seconds: next })
                  }}
                >
                  <option value={5}>5 seconds</option>
                  <option value={10}>10 seconds</option>
                  <option value={15}>15 seconds</option>
                  <option value={30}>30 seconds</option>
                </select>
              </PreferenceRow>
            )}
            <PreferenceRow
              title="Preferred interface"
              description="Starting a monitoring session requires an explicit start action."
            >
              <select
                aria-label="Preferred interface"
                value={prefs.preferredInterface}
                disabled={busy}
                onChange={(e) =>
                  void persist({ preferredInterface: e.target.value })
                }
              >
                <option value="">First available</option>
                {data.interfaces.map((i) => (
                  <option key={i.id} value={i.id} disabled={!i.available}>
                    {i.name}
                    {i.available ? '' : ' · Unavailable'}
                  </option>
                ))}
              </select>
            </PreferenceRow>
            <Link to="/app/monitoring" className="pe-link">
              Open Live Monitoring
            </Link>
          </>
        )}
        {active === 'Administration' && (
          <>
            <PreferenceRow
              title="Current role"
              description="Role and laboratory policy determine available diagnostics."
            >
              <span className="pe-chip">
                <ShieldCheck size={14} />
                {user?.role}
              </span>
            </PreferenceRow>
            {user?.role === 'admin' && !preview && (
              <>
                <PreferenceRow
                  title="Developer Tools & Virtual Camera Lab"
                  description="Enable sandboxed camera simulation, dataset replay and PCAP inspection for admins and analysts."
                >
                  <button
                    className="pe-toggle"
                    role="switch"
                    aria-checked={adminLabEnabled}
                    aria-label="Toggle Developer Tools access"
                    disabled={busy}
                    onClick={() => void toggleAdminLab(!adminLabEnabled)}
                  >
                    <span />
                  </button>
                </PreferenceRow>
                <PreferenceRow
                  title="Host firewall containment"
                  description="Server-side mitigation execution mode configured in backend policy."
                >
                  <span className="pe-chip">
                    {hostMitigationEnabled ? 'Host Firewall Active' : 'Safe Simulation Mode'}
                  </span>
                </PreferenceRow>
              </>
            )}
            {labAccess && (
              <Link className="pe-dev-link" to="/app/developer">
                <FlaskConical size={17} />
                Developer Tools
                <ChevronRight size={15} />
              </Link>
            )}
          </>
        )}
        {feedback && (
          <p
            role={failed ? 'alert' : 'status'}
            className={'pe-feedback' + (failed ? ' error' : '')}
          >
            {feedback}
          </p>
        )}
      </article>
    </section>
  )
}

type Reference = { label: string; incidentId?: string; url?: string }
type ChatMessage = {
  role: 'user' | 'assistant'
  content: string
  references?: Reference[]
  provider?: string
}
type Conversation = {
  id: string
  title: string
  messages: ChatMessage[]
  persisted?: boolean
}
type ChatResponse = {
  answer: string
  provider: string
  references?: Reference[]
  conversationId?: string
}
const questions = [
  'Explain this attack.',
  'What does the SHAP chart mean?',
  'Summarize recent network activity.',
  'What defensive actions are recommended?',
]
function newChat(): Conversation {
  return {
    id:
      crypto.randomUUID?.() ||
      String(Date.now()) + '-' + Math.random().toString(36).slice(2),
    title: 'New conversation',
    messages: [],
    persisted: false,
  }
}

function sampleAnswer(
  prompt: string,
  data: WorkspaceData,
  selected?: Incident,
): ChatResponse {
  const lower = prompt.toLowerCase()
  const incident = selected || data.incidents[0]
  const provider = 'Offline sample'
  if (/activity|recent|network|traffic summary/.test(lower)) {
    const buckets = data.traffic.slice(-6)
    const benign = buckets.reduce((n, b) => n + b.benign, 0)
    const threats = buckets.reduce((n, b) => n + b.threats, 0)
    return {
      provider,
      answer: buckets.length
        ? `The last **${buckets.length} hourly windows** in this sample contain **${benign.toLocaleString()} benign observations** and **${threats.toLocaleString()} threat observations**.\n\nThese counts describe observations in the supplied sample. Several observations can belong to one incident.`
        : 'The sample contains no traffic windows.',
      references: [],
    }
  }
  if (!incident)
    return {
      provider,
      answer: 'There is no incident in the current sample to explain.',
    }
  const device = data.devices.find((d) => d.id === incident.deviceId)
  const reference = [
    { label: incident.id + ' · Investigation', incidentId: incident.id },
  ]
  const opened = `**${incident.title}** (${incident.id})`
  if (/shap|feature|explainab/.test(lower)) {
    const top = [...incident.shap].sort(
      (a, b) => Math.abs(b.value) - Math.abs(a.value),
    )[0]
    return {
      provider,
      answer:
        incident.shapState === 'Available' && top
          ? `For ${opened}, TreeSHAP expresses how each feature moves the model output relative to its baseline.\n\nThe strongest listed contribution is **${top.feature}** (${top.value > 0 ? '+' : ''}${top.value}). ${top.explanation}\n\nOutput scale: ${incident.shapOutput || 'unspecified'}.`
          : `The explanation for ${opened} is **${incident.shapState.toLowerCase()}**. A feature-level answer needs a completed explanation.`,
      references: reference,
    }
  }
  if (/defen|recommend|mitigat|contain|respond|action/.test(lower)) {
    const rec = data.recommendations.find((r) => r.incidentId === incident.id)
    return {
      provider,
      answer: rec
        ? `For ${opened}, the sample response plan recommends **${rec.title}**.\n\n${rec.reason}\n\nCurrent decision: **${rec.status}**. Review the evidence in Response Center before approving a change.`
        : `There is no response recommendation attached to ${opened}. Review its timeline and investigation notes first.`,
      references: reference,
    }
  }
  if (/explain|attack|detect|incident|reason|why|summari/.test(lower)) {
    return {
      provider,
      answer: `${opened} was associated with **${device?.name || incident.deviceId}** at ${hour(incident.time)} UTC on ${date(incident.time)}.\n\n${incident.summary}\n\n**Uncertainty:** ${incident.uncertainty}`,
      references: reference,
    }
  }
  return {
    provider,
    answer:
      'The offline sample companion supports incident explanations, SHAP contributions, network summaries and defensive recommendations.',
  }
}

function Markdown({ text }: { text: string }) {
  const html = marked.parse(text, { async: false, gfm: true, breaks: true })
  const clean = DOMPurify.sanitize(html, {
    ALLOWED_TAGS: [
      'p',
      'strong',
      'em',
      'ol',
      'ul',
      'li',
      'code',
      'pre',
      'blockquote',
      'br',
      'h3',
      'h4',
      'table',
      'thead',
      'tbody',
      'tr',
      'th',
      'td',
    ],
    ALLOWED_ATTR: [],
  })
  return (
    <div className="pa-markdown" dangerouslySetInnerHTML={{ __html: clean }} />
  )
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object'
}

function parseRefs(value: unknown): Reference[] {
  if (!Array.isArray(value)) return []
  return value
    .filter(isObject)
    .filter(
      (r) =>
        typeof r.label === 'string' &&
        (typeof r.incidentId === 'string' ||
          (typeof r.url === 'string' && /^https:\/\//i.test(r.url))),
    )
    .slice(0, 12)
    .map((r) => ({
      label: String(r.label).slice(0, 200),
      incidentId: typeof r.incidentId === 'string' ? r.incidentId : undefined,
      url:
        typeof r.url === 'string' && /^https:\/\//i.test(r.url)
          ? r.url
          : undefined,
    }))
}

function parseChat(raw: unknown): ChatResponse {
  if (
    !isObject(raw) ||
    typeof raw.answer !== 'string' ||
    !raw.answer.trim() ||
    typeof raw.provider !== 'string' ||
    !raw.provider.trim()
  )
    throw new Error(
      'The chat adapter returned an invalid reply. Verify its answer and provider mapping.',
    )
  return {
    answer: raw.answer,
    provider: raw.provider,
    references: parseRefs(raw.references),
    conversationId:
      typeof raw.conversationId === 'string' ? raw.conversationId : undefined,
  }
}

function restoreChat(key: string, preview: boolean): Conversation[] {
  if (!preview) return [newChat()]
  const saved = readLocal<unknown>(key, null)
  if (!Array.isArray(saved)) return [newChat()]
  const chats = saved
    .filter(isObject)
    .filter(
      (c) =>
        typeof c.id === 'string' &&
        typeof c.title === 'string' &&
        Array.isArray(c.messages),
    )
    .slice(0, 8)
    .map((c) => ({
      id: String(c.id),
      title: String(c.title).slice(0, 80),
      messages: (c.messages as unknown[])
        .filter(isObject)
        .filter(
          (m) =>
            (m.role === 'user' || m.role === 'assistant') &&
            typeof m.content === 'string',
        )
        .slice(-50)
        .map((m) => ({
          role: m.role as 'user' | 'assistant',
          content: String(m.content),
          references: parseRefs(m.references),
          provider: typeof m.provider === 'string' ? m.provider : undefined,
        })),
    }))
  return chats.length ? chats : [newChat()]
}

export function Assistant() {
  const { mode, user } = useSession()
  return <ChatPanel key={mode + ':' + user?.id} />
}

function ChatPanel() {
  const { mode, user } = useSession()
  const { data } = useWorkspace()
  const prefs = usePersonalPreferences()
  const { pathname } = useLocation()
  const preview = mode === 'preview'
  const storageKey = 'assistant:' + mode + ':' + (user?.id || '')
  const [chats, setChats] = useState(() => restoreChat(storageKey, preview))
  const [current, setCurrent] = useState(chats[0].id)
  const [open, setOpen] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const [failure, setFailure] = useState('')
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const opener = useRef<HTMLButtonElement>(null)
  const lastMessage = useRef<HTMLDivElement>(null)
  const alive = useRef(true)
  const chat = chats.find((c) => c.id === current) || chats[0]
  const incident = data.incidents.find(
    (i) => pathname === '/app/incidents/' + encodeURIComponent(i.id),
  )

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  useEffect(() => {
    if (open && !dialog.current?.open) dialog.current?.showModal()
    if (!open && dialog.current?.open) dialog.current.close()
  }, [open])

  useEffect(() => {
    if (preview || !open) return
    let active = true
    void request<unknown>('assistantConversations')
      .then((res) => {
        if (!active) return
        const serverConvs = asArray(res)
          .map((item): Conversation | null => {
            const r = asRecord(item)
            const id = str(r?.id)
            if (!id) return null
            return {
              id,
              title: str(r?.title) || 'SOC Consultation',
              messages: [],
              persisted: true,
            }
          })
          .filter((x): x is Conversation => Boolean(x))
        if (!serverConvs.length) return
        setChats((prev) => {
          const existing = new Map(prev.map((c) => [c.id, c]))
          const merged = [
            ...prev.filter((c) => !c.persisted),
            ...serverConvs.map((sc) => existing.get(sc.id) ?? sc),
          ]
          return merged.slice(0, 12)
        })
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [preview, open])

  const thread = chat.messages.length
  useEffect(() => {
    if (open) lastMessage.current?.scrollIntoView({ block: 'nearest' })
  }, [thread, busy, open, current, historyOpen])

  useEffect(() => {
    if (preview) {
      try {
        saveLocal(storageKey, chats)
      } catch {
        setFailure(
          'This browser could not save the preview conversation. It is available for this visit.',
        )
      }
    }
  }, [storageKey, preview, chats])

  async function selectConversation(c: Conversation) {
    setCurrent(c.id)
    setHistoryOpen(false)
    setFailure('')
    setDraft('')
    if (preview || !c.persisted || c.messages.length) return
    try {
      const detail = asRecord(
        await request<unknown>('assistantConversation', { id: c.id }),
      )
      const msgs: ChatMessage[] = asArray(detail?.messages).map((m) => {
        const mr = asRecord(m)
        const sender = str(mr?.sender).toLowerCase()
        return {
          role: sender === 'user' ? 'user' : 'assistant',
          content: str(mr?.content),
        }
      })
      if (alive.current) {
        setChats((prev) =>
          prev.map((item) =>
            item.id === c.id ? { ...item, messages: msgs } : item,
          ),
        )
      }
    } catch {
      /* ignore */
    }
  }

  async function removeConversation(id: string) {
    if (preview || busy) return
    try {
      await request('deleteAssistantConversation', { id })
      setChats((prev) => {
        const filtered = prev.filter((c) => c.id !== id)
        if (!filtered.length) {
          const blank = newChat()
          setCurrent(blank.id)
          return [blank]
        }
        if (current === id) setCurrent(filtered[0].id)
        return filtered
      })
    } catch (e) {
      setFailure(message(e))
    }
  }

  async function send(value: string) {
    const text = value.trim()
    if (!text || lock.current) return
    lock.current = true
    setBusy(true)
    setDraft('')
    setFailure('')
    setHistoryOpen(false)
    const recordId = chat.id
    const recent = chat.messages
      .slice(-24)
      .map((m) => ({ role: m.role, content: m.content }))
    const add = (m: ChatMessage, newId?: string) =>
      setChats((prev) =>
        prev.map((c) =>
          c.id !== recordId
            ? c
            : {
                ...c,
                id: newId || c.id,
                persisted: Boolean(newId) || c.persisted,
                title: c.messages.length ? c.title : text.slice(0, 60),
                messages: [...c.messages, m].slice(-50),
              },
        ),
      )
    add({ role: 'user', content: text })
    try {
      const reply = preview
        ? sampleAnswer(text, data, incident)
        : parseChat(
            await request('chat', {
              message: text,
              ...(chat.persisted ? { conversationId: chat.id } : {}),
              ...(incident ? { incidentId: incident.id } : {}),
              currentPage: pathname,
              history: recent,
            }),
          )
      if (alive.current) {
        add(
          {
            role: 'assistant',
            content: reply.answer,
            provider: reply.provider,
            references: reply.references,
          },
          reply.conversationId,
        )
        if (reply.conversationId && reply.conversationId !== recordId) {
          setCurrent(reply.conversationId)
        }
      }
    } catch (e) {
      if (alive.current) {
        setFailure(message(e))
        setDraft(text)
      }
    } finally {
      lock.current = false
      if (alive.current) setBusy(false)
    }
  }

  function fresh() {
    if (busy) return
    if (!chat.messages.length) {
      setHistoryOpen(false)
      setDraft('')
      setFailure('')
      return
    }
    const next = newChat()
    setChats((prev) => [next, ...prev].slice(0, 10))
    setCurrent(next.id)
    setHistoryOpen(false)
    setDraft('')
    setFailure('')
  }

  function close() {
    setOpen(false)
    setHistoryOpen(false)
  }

  function compose(e: FormEvent) {
    e.preventDefault()
    void send(draft)
  }

  return (
    <div className="pers pa-widget">
      <button
        type="button"
        className="pa-launch"
        ref={opener}
        aria-label="Open AI assistant"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <span className="pa-crystal" aria-hidden="true">
          <Sparkles size={24} />
        </span>
        <span>Ask KRONOS</span>
      </button>
      <dialog
        ref={dialog}
        className="pa-panel"
        aria-labelledby="pa-title"
        onClose={() => {
          setOpen(false)
          opener.current?.focus()
        }}
        onCancel={() => setOpen(false)}
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            const r = e.currentTarget.getBoundingClientRect()
            if (
              e.clientX < r.left ||
              e.clientX > r.right ||
              e.clientY < r.top ||
              e.clientY > r.bottom
            )
              close()
          }
        }}
      >
        <div className="pa-inner">
          <header className="pa-head">
            <span className="pa-orb">
              <Sparkles size={22} />
            </span>
            <div>
              <h2 id="pa-title">KRONOS Assistant</h2>
              <p>
                {preview
                  ? 'Offline sample companion'
                  : data.vitals.provider || 'Provider unavailable'}
              </p>
            </div>
            <button
              type="button"
              className="pa-icon"
              aria-label="Conversation history"
              aria-pressed={historyOpen}
              onClick={() => setHistoryOpen((v) => !v)}
            >
              <History size={18} />
            </button>
            <button
              type="button"
              className="pa-icon"
              aria-label="New conversation"
              disabled={busy}
              onClick={fresh}
            >
              <Plus size={18} />
            </button>
            <button
              type="button"
              className="pa-icon"
              aria-label="Close assistant"
              onClick={close}
            >
              <X size={18} />
            </button>
          </header>
          {historyOpen ? (
            <div className="pa-history">
              <h3>Conversation history</h3>
              <p>
                {preview
                  ? 'Saved on this device for this preview identity.'
                  : 'Persisted in your authenticated backend session.'}
              </p>
              {chats.map((c) => (
                <div key={c.id} className="pa-hist-row">
                  <button
                    type="button"
                    onClick={() => void selectConversation(c)}
                  >
                    <MessageCircle size={17} />
                    <span>{c.title}</span>
                    {current === c.id && <Check size={15} />}
                  </button>
                  {!preview && c.persisted && (
                    <button
                      type="button"
                      className="pa-hist-del"
                      aria-label={'Delete conversation ' + c.title}
                      onClick={() => void removeConversation(c.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <>
              <div
                className="pa-scroll"
                aria-live="polite"
                aria-relevant="additions"
              >
                {incident && (
                  <div className="pa-context">
                    <ListFilter size={14} />
                    Incident context · {incident.id}
                  </div>
                )}
                {!chat.messages.length && (
                  <div className="pa-welcome">
                    <div className="pa-orb large">
                      <Bot size={29} />
                    </div>
                    <h3>What would you like to understand?</h3>
                    <p>
                      {incident
                        ? 'Ask about the evidence or the next steps in this investigation.'
                        : 'Explore a detection, read its evidence, or review network activity.'}
                    </p>
                    {prefs.assistantSuggestions && (
                      <div className="pa-prompts">
                        {questions.map((q) => (
                          <button
                            key={q}
                            type="button"
                            onClick={() => void send(q)}
                          >
                            {q}
                            <ChevronRight size={14} />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                {chat.messages.map((m, i) => (
                  <article key={i} className={'pa-message ' + m.role}>
                    <div className="pa-speaker">
                      {m.role === 'user'
                        ? 'You'
                        : preview
                          ? 'Sample response'
                          : m.provider || 'Assistant'}
                    </div>
                    {m.role === 'assistant' ? (
                      <Markdown text={m.content} />
                    ) : (
                      <p>{m.content}</p>
                    )}
                    {m.references?.length ? (
                      <div className="pa-refs">
                        {m.references.map((r, j) =>
                          r.incidentId ? (
                            <Link
                              key={j}
                              to={
                                '/app/incidents/' +
                                encodeURIComponent(r.incidentId)
                              }
                              onClick={close}
                            >
                              {r.label}
                            </Link>
                          ) : (
                            r.url && (
                              <a
                                key={j}
                                href={r.url}
                                target="_blank"
                                rel="noreferrer"
                              >
                                {r.label}
                              </a>
                            )
                          ),
                        )}
                      </div>
                    ) : null}
                  </article>
                ))}
                {busy && (
                  <p className="pa-thinking" role="status">
                    Preparing a response…
                  </p>
                )}
                {failure && (
                  <p className="pe-feedback error" role="alert">
                    {failure}
                  </p>
                )}
                <div ref={lastMessage} />
              </div>
              <form className="pa-compose" onSubmit={compose}>
                <textarea
                  rows={2}
                  aria-label="Message the assistant"
                  placeholder="Ask KRONOS a question…"
                  maxLength={4000}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (
                      e.key === 'Enter' &&
                      !e.shiftKey &&
                      !e.nativeEvent.isComposing
                    ) {
                      e.preventDefault()
                      void send(draft)
                    }
                  }}
                />
                <button
                  type="submit"
                  aria-label="Send message"
                  disabled={busy || !draft.trim()}
                >
                  <Send size={17} />
                </button>
              </form>
            </>
          )}
        </div>
      </dialog>
    </div>
  )
}
