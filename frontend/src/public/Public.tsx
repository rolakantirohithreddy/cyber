import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  Aperture,
  Box,
  Cpu,
  Layers3,
  Menu,
  Moon,
  Orbit,
  PanelTop,
  Radio,
  Sun,
  X,
} from 'lucide-react'
import { Brand } from '../components/Brand'
import { useSession } from '../state'
import { Article, Exhibits } from './Exhibits'
import './public.css'
const links = [
  ['Platform', '/#platform'],
  ['Technology', '/technology'],
  ['How It Works', '/#how-it-works'],
  ['Research', '/research'],
  ['Documentation', '/documentation'],
]
const layers = [
  {
    name: 'Signal intake',
    desc: 'Connected devices provide network-flow observations.',
    icon: Radio,
  },
  {
    name: 'Reasoning core',
    desc: 'Model decisions are traced back to the features that shaped them.',
    icon: Cpu,
  },
  {
    name: 'Human review',
    desc: 'An analyst reviews the evidence before approving a response.',
    icon: Aperture,
  },
]
function ConsoleLink() {
  const { user } = useSession()
  return (
    <Link className="btn soft" to={user ? '/app' : '/login'}>
      <PanelTop size={17} />
      Launch Console
    </Link>
  )
}
function Hero() {
  const [layer, select] = useState(1),
    figure = useRef<HTMLElement>(null)
  return (
    <>
      <section className="hero">
        <div className="hero-grid">
          <div className="hero-copy">
            <div className="hero-kicker">
              <span className="pulsemark">
                <i />
                <i />
                <i />
                <i />
              </span>
              EXPLAINABLE IoT SECURITY
            </div>
            <h1>
              Intelligence
              <br />
              <em>beyond</em> threats<span>.</span>
            </h1>
            <p>
              KRONOS combines machine learning, explainable AI and coordinated
              multi-agent intelligence to detect, understand and respond to
              cybersecurity threats across connected IoT environments.
            </p>
            <div className="btnrow">
              <Link className="btn primary" to="/#platform">
                Explore Platform
              </Link>
              <ConsoleLink />
            </div>
          </div>
          <figure
            className="hero-figure"
            ref={figure}
            aria-label="Interactive illustration of the KRONOS intelligence core"
            onPointerMove={(e) => {
              if (e.pointerType !== 'mouse') return
              const rect = e.currentTarget.getBoundingClientRect()
              figure.current?.style.setProperty(
                '--drift',
                ((e.clientX - rect.left) / rect.width) * 9 - 4.5 + 'px',
              )
            }}
            onPointerLeave={() =>
              figure.current?.style.setProperty('--drift', '0px')
            }
          >
            <div className="hero-gridlines" />
            <div className="orbital orbit-a" />
            <div className="orbital orbit-b" />
            <img
              className="hero-art"
              src="/art/prism.webp"
              fetchPriority="high"
              alt="Faceted glass prism refracting violet, cyan and peach light"
            />
            {layers.map(({ name, icon: Icon }, i) => (
              <button
                key={name}
                className={
                  'layerpin pin-' + i + (layer === i ? ' selected' : '')
                }
                aria-pressed={layer === i}
                onClick={() => select(i)}
              >
                <Icon size={15} />
                {name}
              </button>
            ))}
            <figcaption>
              <Orbit size={17} />
              <span>
                <strong>{layers[layer].name}</strong> · {layers[layer].desc}
              </span>
            </figcaption>
          </figure>
        </div>
      </section>
      <div className="specstrip">
        <div className="specinner">
          <div className="spec-title">
            <span className="specsymbol">
              <Layers3 />
            </span>
            <strong>
              Inside the
              <br />
              platform
            </strong>
          </div>
          {[
            [Box, '02', 'Detection stages'],
            [Radio, '39', 'Model inputs'],
            [Orbit, '06', 'Coordinated agents'],
          ].map(([I, val, txt]) => {
            const Icon = I as typeof Box
            return (
              <div className="spec" key={String(txt)}>
                <Icon size={23} />
                <b>{String(val)}</b>
                <span>{String(txt)}</span>
              </div>
            )
          })}
        </div>
      </div>
    </>
  )
}
export default function Public() {
  const { pathname, hash, key } = useLocation(),
    [open, setOpen] = useState(false),
    { theme, setTheme } = useSession()
  useEffect(() => {
    setOpen(false)
    if (hash) {
      const f = requestAnimationFrame(() =>
        document.getElementById(hash.slice(1))?.scrollIntoView(),
      )
      return () => cancelAnimationFrame(f)
    }
    window.scrollTo(0, 0)
  }, [pathname, hash, key])
  useEffect(() => {
    if (!open) return
    const close = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('keydown', close)
    return () => document.removeEventListener('keydown', close)
  }, [open])
  return (
    <div className="public">
      <header className="public-head">
        <div className="publicnav">
          <Brand />
          <nav className={open ? 'opened' : ''} aria-label="Public navigation">
            {links.map(([label, to]) => (
              <Link key={label} to={to}>
                {label}
              </Link>
            ))}
            <Link className="mobile-sign" to="/login">
              Sign In
            </Link>
          </nav>
          <div className="public-tools">
            <button
              className="iconbtn"
              aria-label="Switch theme"
              onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
            >
              {theme === 'light' ? <Moon /> : <Sun />}
            </button>
            <Link className="signin" to="/login">
              Sign In
            </Link>
            <Link className="btn inkbtn" to="/register">
              Create Account
            </Link>
            <button
              aria-label="Toggle navigation"
              aria-expanded={open}
              className="iconbtn mobile-nav"
              onClick={() => setOpen(!open)}
            >
              {open ? <X /> : <Menu />}
            </button>
          </div>
        </div>
      </header>
      <main id="main-content">
        {pathname === '/' ? (
          <>
            <Hero />
            <Exhibits />
            <section className="closing">
              <div className="closing-pattern" />
              <div>
                <span className="mini">KRONOS</span>
                <h2>
                  A smarter way to
                  <br />
                  understand cybersecurity.
                </h2>
                <div className="btnrow">
                  <Link className="btn lightbtn" to="/register">
                    Get Started
                  </Link>
                  <Link className="btn ghostlight" to="/login">
                    Sign In
                  </Link>
                  <Link className="textlight" to="/technology">
                    Explore Technology
                  </Link>
                </div>
              </div>
            </section>
          </>
        ) : (
          <Article />
        )}
      </main>
      <footer className="foot">
        <Brand />
        <p>Intelligence beyond threats.</p>
        <nav>
          {[
            ...links.filter(([l]) => l !== 'How It Works'),
            ['Privacy', '/privacy'],
            ['Project', '/project'],
          ].map(([l, to]) => (
            <Link key={l} to={to}>
              {l}
            </Link>
          ))}
        </nav>
      </footer>
    </div>
  )
}
