import { useEffect, useRef, useState } from 'react'
import {
  Link,
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
} from 'react-router-dom'
import {
  Activity,
  Archive,
  Bell,
  Check,
  ChevronDown,
  FlaskConical,
  Globe2,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings as Gear,
  ShieldCheck,
  ShieldAlert,
  Sun,
  Workflow,
  X,
} from 'lucide-react'
import { Brand } from './components/Brand'
import { Assistant, usePersonalPreferences } from './personal/Personal'
import { canLab, useSession, useWorkspace } from './state'
import { message, readLocal, saveLocal } from './util'
import './workspace.css'
export const modules = [
  { label: 'Overview', to: '/app', icon: LayoutDashboard },
  { label: 'Network', to: '/app/network', icon: Network },
  { label: 'Live Monitoring', to: '/app/monitoring', icon: Activity },
  { label: 'Threats & Incidents', to: '/app/incidents', icon: ShieldAlert },
  { label: 'Response Center', to: '/app/response', icon: ShieldCheck },
  { label: 'AI Intelligence', to: '/app/intelligence', icon: Workflow },
  { label: 'Reports & History', to: '/app/reports', icon: Archive },
  { label: 'Settings', to: '/app/settings', icon: Gear },
]
export default function Shell() {
  const { data, mutate } = useWorkspace(),
    { mode, user, theme, setTheme, logout } = useSession(),
    prefs = usePersonalPreferences(),
    nav = useNavigate(),
    { pathname } = useLocation()
  const [small, screen] = useState(
    () => matchMedia('(max-width:880px)').matches,
  )
  useEffect(() => {
    const media = matchMedia('(max-width:880px)')
    const sync = () => {
      screen(media.matches)
      if (!media.matches) M(false)
    }
    media.addEventListener('change', sync)
    return () => media.removeEventListener('change', sync)
  }, [])
  const [collapsed, C] = useState(() => readLocal('collapsed', false)),
    [mobile, M] = useState(false),
    [pop, P] = useState(''),
    [q, Q] = useState(''),
    [err, E] = useState('')
  const dialog = useRef<HTMLDialogElement>(null),
    search = useRef<HTMLInputElement>(null),
    openSearch = useRef<HTMLButtonElement>(null)
  const name = prefs.displayName || user?.name || 'Analyst',
    current =
      modules.filter((x) => x.to !== '/app' && pathname.startsWith(x.to))[0]
        ?.label ||
      (pathname.includes('/developer') ? 'Developer Tools' : 'Overview')
  const close = () => {
    dialog.current?.close()
    P('')
  }
  useEffect(() => {
    M(false)
    P('')
    window.scrollTo(0, 0)
  }, [pathname])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault()
        P('Search')
      }
      if (e.key === 'Escape') {
        M(false)
        P('')
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  useEffect(() => {
    if (pop) {
      dialog.current?.showModal()
      if (pop === 'Search') search.current?.focus()
    } else dialog.current?.close()
  }, [pop])
  const entries = [
    ...modules.map((x) => ({ label: x.label, path: x.to, info: 'Module' })),
    ...data.incidents.map((i) => ({
      label: i.id + ' · ' + i.title,
      path: '/app/incidents/' + i.id,
      info: 'Incident',
    })),
    ...data.devices.map((d) => ({
      label: d.name,
      path: '/app/network?device=' + encodeURIComponent(d.id),
      info: 'Device',
    })),
  ]
    .filter((x) =>
      (x.label + ' ' + x.info).toLowerCase().includes(q.toLowerCase()),
    )
    .slice(0, 12)
  const notices = data.notices.filter(
    (n) => prefs.noticeFilter !== 'unread' || !n.read,
  )
  const sidenav = (
    <>
      <div className="sidelogo">
        <Brand />
        <button
          type="button"
          aria-label="Close navigation"
          className="mobclose"
          onClick={() => M(false)}
        >
          <X size={21} />
        </button>
      </div>
      <div className="sidecap">WORKSPACE</div>
      <nav aria-label="Workspace navigation">
        {modules.map(({ to, label, icon: Icon }) => (
          <NavLink
            title={label}
            aria-label={label}
            to={to}
            key={to}
            end={to === '/app'}
            onClick={() => M(false)}
          >
            <Icon size={18} />
            <span>{label}</span>
          </NavLink>
        ))}
        {canLab(user) && (
          <NavLink
            title="Developer Tools"
            aria-label="Developer Tools"
            to="/app/developer"
            onClick={() => M(false)}
          >
            <FlaskConical size={18} />
            <span>Developer Tools</span>
          </NavLink>
        )}
      </nav>
      <div className="sidebottom">
        <Link to="/">
          <Globe2 size={17} />
          <span>Public website</span>
        </Link>
        <button
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          onClick={() => {
            C(!collapsed)
            saveLocal('collapsed', !collapsed)
          }}
        >
          {collapsed ? (
            <PanelLeftOpen size={17} />
          ) : (
            <PanelLeftClose size={17} />
          )}
          <span>Collapse sidebar</span>
        </button>
      </div>
    </>
  )
  return (
    <div
      className={
        'shell' + (collapsed ? ' compact' : '') + (mobile ? ' mobileopen' : '')
      }
    >
      <aside className="side" inert={small && !mobile}>
        {sidenav}
      </aside>
      {mobile && (
        <button
          className="scrim"
          aria-label="Close mobile navigation"
          onClick={() => M(false)}
        />
      )}
      <div className="workbody" inert={small && mobile}>
        <header className="worktop">
          <button
            className="iconbtn mobopen"
            aria-label="Open navigation"
            aria-expanded={mobile}
            onClick={() => M(true)}
          >
            <Menu />
          </button>
          <span className="crumb">
            Workspace <i>/</i> <b>{current}</b>
          </span>
          <div className="toptools">
            <button
              ref={openSearch}
              aria-label="Search workspace"
              className="searchbutton"
              onClick={() => {
                Q('')
                P('Search')
              }}
            >
              <Search size={16} />
              <span>Search workspace</span>
              <kbd>Ctrl K</kbd>
            </button>
            <button
              className="iconbtn"
              aria-label="Notifications"
              onClick={() => P('Notifications')}
            >
              <Bell />
              {data.notices.some((n) => !n.read) && <i className="unread" />}
            </button>
            <button
              className="iconbtn"
              aria-label="Switch theme"
              onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
            >
              {theme === 'light' ? <Moon /> : <Sun />}
            </button>
            <button
              className="profilebutton"
              aria-label="User profile menu"
              onClick={() => P('Account')}
            >
              <b>
                {name
                  .split(' ')
                  .map((x) => x[0])
                  .slice(0, 2)
                  .join('')}
              </b>
              <ChevronDown size={13} />
            </button>
          </div>
        </header>
        <div className="workspace-content" id="main-content">
          <div className="workmeta">
            <span className="modechip">
              <span />
              {mode === 'preview' ? 'Preview Workspace' : 'Connected Workspace'}
            </span>
            <span>
              {mode === 'preview'
                ? 'Illustrative sample data'
                : 'Authenticated backend'}{' '}
              · <b>{data.vitals.monitoring}</b>
            </span>
          </div>
          <Outlet />
        </div>
        <Assistant />
      </div>
      <dialog
        ref={dialog}
        className="shellmodal"
        onCancel={() => P('')}
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            const b = e.currentTarget.getBoundingClientRect()
            if (
              e.clientX < b.left ||
              e.clientX > b.right ||
              e.clientY < b.top ||
              e.clientY > b.bottom
            )
              close()
          }
        }}
        aria-labelledby="shell-modal-title"
      >
        <div className="modalhead">
          <h2 id="shell-modal-title">{pop}</h2>
          <button className="iconbtn" onClick={close} aria-label="Close panel">
            <X />
          </button>
        </div>
        {pop === 'Search' && (
          <>
            <label className="finder">
              <Search size={18} />
              <input
                ref={search}
                value={q}
                onChange={(e) => Q(e.target.value)}
                placeholder="Search modules, incidents or devices"
                aria-label="Search modules, incidents or devices"
              />
            </label>
            <div className="resultlist">
              {entries.map((x) => (
                <Link to={x.path} key={x.path + x.label} onClick={close}>
                  {x.label}
                  <small>{x.info}</small>
                </Link>
              ))}
              {!entries.length && <p>No matching records.</p>}
            </div>
          </>
        )}
        {pop === 'Notifications' && (
          <>
            <button
              className="btn soft"
              onClick={() =>
                void mutate('markRead', { id: 'all' }).catch((e) =>
                  E(message(e)),
                )
              }
            >
              <Check size={15} />
              Mark all as read
            </button>
            <div className="resultlist">
              {notices.map((n) => (
                <div key={n.id}>
                  <b>{n.title}</b>
                  <p>{n.detail}</p>
                  {n.incidentId && (
                    <Link to={'/app/incidents/' + n.incidentId} onClick={close}>
                      Open incident
                    </Link>
                  )}
                </div>
              ))}
              {!notices.length && <p>No notifications in this view.</p>}
            </div>
          </>
        )}
        {pop === 'Account' && (
          <>
            <p>
              <b>{name}</b>
              <br />
              {user?.email}
            </p>
            <div className="resultlist">
              <Link to="/app/settings?tab=profile" onClick={close}>
                <Gear size={16} />
                Profile settings
              </Link>
              {canLab(user) && (
                <Link to="/app/developer" onClick={close}>
                  <FlaskConical size={16} />
                  Developer Tools
                </Link>
              )}
              <button
                onClick={async () => {
                  try {
                    await logout()
                    close()
                    nav('/')
                  } catch (e) {
                    E(message(e))
                  }
                }}
              >
                <LogOut size={16} />
                Sign out
              </button>
            </div>
          </>
        )}
        {err && <p role="alert">{err}</p>}
      </dialog>
    </div>
  )
}
