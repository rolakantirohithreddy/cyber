import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Activity,
  ArrowRight,
  BookOpen,
  Bot,
  BrainCircuit,
  CheckCircle2,
  ChevronRight,
  Cpu,
  Database,
  Eye,
  FileText,
  HelpCircle,
  Laptop,
  Layers,
  Lock,
  Menu,
  MessageSquare,
  Moon,
  Network,
  Radio,
  RotateCcw,
  Shield,
  ShieldCheck,
  Sparkles,
  Sun,
  Terminal,
  User as UserIcon,
  X,
} from 'lucide-react'
import { KronosSymbol } from '@/assets/brand/KronosSymbol'
import { HeroNetworkCanvas } from '@/components/public/HeroNetworkCanvas'
import { useThemeStore } from '@/stores/themeStore'
import { useAuthStore } from '@/stores/authStore'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'

export const LandingPage: React.FC = () => {
  const navigate = useNavigate()
  const { resolvedTheme, toggleTheme } = useThemeStore()
  const { user, token } = useAuthStore()
  const isAuthenticated = Boolean(user && token)

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [archStep, setArchStep] = useState<number>(0)
  const [shapScenario, setShapScenario] = useState<'flood' | 'scan' | 'normal'>('flood')
  const [activeAgent, setActiveAgent] = useState<number>(0)
  const [previewTab, setPreviewTab] = useState<'overview' | 'incidents' | 'ai'>('overview')

  const navLinks = [
    { label: 'Platform', href: '#platform' },
    { label: 'Technology', href: '#technology' },
    { label: 'Solutions', href: '#solutions' },
    { label: 'Research', href: '#research' },
    { label: 'Documentation', href: '#documentation' },
  ]

  const archSteps = [
    {
      step: '01',
      title: 'Passive Traffic Observation',
      plain: 'Watches metadata summaries of network packets — without inspecting private content.',
      detail:
        'Captures local wire packets or paired remote IoT device flows across a configurable sliding window and groups bidirectional traffic into structured flows.',
      badge: 'Flow Capture',
    },
    {
      step: '02',
      title: '39-Signal Flow Summary',
      plain: 'Measures speed, timing, packet size, and connection flags across each conversation.',
      detail:
        'Normalizes packets into 39 standardized CICIoT2023 numerical signals (packet rate, inter-arrival time, byte volume, protocol flags) validated strictly before inference.',
      badge: 'Feature Schema',
    },
    {
      step: '03',
      title: 'Two-Stage XGBoost Detection',
      plain: 'First checks whether traffic looks unusual; then identifies the specific threat category.',
      detail:
        'Stage 1 separates normal activity from threats quickly, escalating only suspicious flows to Stage 2 so everyday traffic stays fast and responsive.',
      badge: 'Two-Stage ML',
    },
    {
      step: '04',
      title: 'TreeSHAP Evidence Breakdown',
      plain: 'Highlights in plain terms why the model flagged an alert instead of giving a mystery score.',
      detail:
        'Computes exact additive Shapley feature contributions so analysts can verify which traffic behaviors increased or lowered the alert probability.',
      badge: 'Explainable AI',
    },
    {
      step: '05',
      title: 'Six-Agent Reasoning & RAG',
      plain: 'Six specialized checks gather threat context, compute urgency, and draft safe next steps.',
      detail:
        'Runs deterministic evidence synthesis, MITRE ATT&CK / NIST / CISA knowledge retrieval, calibrated risk scoring, mitigation planning, gateway safety checks, and report drafting.',
      badge: 'Multi-Agent',
    },
    {
      step: '06',
      title: 'Guarded Containment & Rollback',
      plain: 'Protects devices only after clear checks and analyst approval, with full undo support.',
      detail:
        'Safety policies block rules that could isolate gateways or loopback addresses. Every executed rule can be audited, rolled back cleanly, and exported to PDF.',
      badge: 'Safe Response',
    },
  ]

  const shapExamples = {
    flood: {
      verdict: 'Suspicious Burst Activity',
      note: 'A device suddenly sent thousands of tiny connection requests in seconds — typical of an overwhelmed network flood.',
      tone: 'text-crimson-threat',
      bars: [
        { name: 'Connection Speed (Rate)', reason: 'Far faster than usual smart device traffic', val: '+0.48', width: '90%', risk: true },
        { name: 'Half-Open Requests (SYN Count)', reason: 'Repeated connection starts without finishing', val: '+0.34', width: '72%', risk: true },
        { name: 'Gap Between Packets (IAT)', reason: 'Almost zero pause between consecutive packets', val: '+0.21', width: '52%', risk: true },
        { name: 'Normal Encrypted Web Traffic', reason: 'Standard HTTPS session signals reduce false suspicion', val: '-0.09', width: '24%', risk: false },
      ],
    },
    scan: {
      verdict: 'Network Probing Pattern',
      note: 'Sequential attempts tried multiple ports quickly, like someone checking every door on a building.',
      tone: 'text-amber-warning',
      bars: [
        { name: 'SYN Flag Ratio', reason: 'Many connection probes without data transfer', val: '+0.39', width: '78%', risk: true },
        { name: 'Small Packet Size (AVG)', reason: 'Tiny uniform header-only probes', val: '+0.26', width: '58%', risk: true },
        { name: 'Low Byte Volume (Tot sum)', reason: 'Small overall payload lowers flood severity', val: '-0.12', width: '30%', risk: false },
        { name: 'Time Between Probes', reason: 'Automated cadence matching port sweep tools', val: '+0.19', width: '44%', risk: true },
      ],
    },
    normal: {
      verdict: 'Healthy Everyday Behavior',
      note: 'Steady packet intervals and balanced acknowledgements confirm normal IoT operation.',
      tone: 'text-emerald-signal',
      bars: [
        { name: 'Packet Size Balance (AVG)', reason: 'Consistent framing matches normal telemetry', val: '-0.44', width: '84%', risk: false },
        { name: 'Balanced Acknowledgements (ACK)', reason: 'Two-way healthy device conversation', val: '-0.31', width: '64%', risk: false },
        { name: 'Calm Inter-Arrival Time', reason: 'Regular interval instead of flood bursts', val: '-0.22', width: '48%', risk: false },
        { name: 'Header Overhead', reason: 'Expected standard protocol headers', val: '-0.08', width: '20%', risk: false },
      ],
    },
  }

  const agents = [
    {
      name: 'Evidence Agent',
      subtitle: 'Turns model math into plain findings',
      summary:
        'Reads the 39 measured flow signals and TreeSHAP scores, then writes clear evidence sentences explaining what changed on the wire.',
      output: 'Top contributing network behaviors',
    },
    {
      name: 'Threat Knowledge Agent (RAG)',
      subtitle: 'Matches patterns to documented references',
      summary:
        'Looks up matching MITRE ATT&CK, NIST, and CISA guidance from KRONOS’s local cybersecurity library instead of inventing advice.',
      output: 'Verified technique & reference context',
    },
    {
      name: 'Risk Scoring Agent',
      subtitle: 'Combines confidence and potential impact',
      summary:
        'Weighs detector certainty, threat severity, and frequency on a consistent 0–100 urgency scale so teams prioritize critical alerts first.',
      output: 'Calibrated 0–100 risk rating',
    },
    {
      name: 'Mitigation Planner Agent',
      subtitle: 'Recommends targeted containment options',
      summary:
        'Proposes practical protective actions tailored to the attack type — such as rate limiting or blocking only the offending source address.',
      output: 'Actionable containment plan',
    },
    {
      name: 'Safety Validator Agent',
      subtitle: 'Prevents accidental network outage',
      summary:
        'Checks every proposed containment rule before it can run, blocking actions targeting your gateway, loopback, or critical management IP.',
      output: 'Safety gate approval or rejection',
    },
    {
      name: 'Report Synthesizer Agent',
      subtitle: 'Creates clear incident briefings',
      summary:
        'Packages timeline events, evidence, and response history into structured records and downloadable executive PDF incident reports.',
      output: 'Audit-ready report summary',
    },
  ]

  const currentShap = shapExamples[shapScenario]

  return (
    <div className="min-h-screen bg-canvas text-text-primary">
      {/* ── Public Top Navigation Bar (AWS-inspired clarity) ─────────────────── */}
      <header className="sticky top-0 z-50 h-16 border-b border-border-subtle bg-canvas-primary/85 backdrop-blur-md">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-8">
            <Link to="/" className="flex items-center gap-2.5 group shrink-0">
              <KronosSymbol className="w-8 h-8 text-violet-intelligence group-hover:scale-105 transition-transform" />
              <div className="flex flex-col leading-none">
                <span className="font-display font-bold text-lg tracking-wider text-text-primary">
                  KRONOS
                </span>
                <span className="text-[10px] font-medium text-text-muted">
                  IoT Cyber Intelligence
                </span>
              </div>
            </Link>

            <nav aria-label="Public navigation" className="hidden lg:flex items-center gap-6 text-sm font-medium text-text-secondary">
              {navLinks.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  className="hover:text-text-primary transition-colors py-1"
                >
                  {item.label}
                </a>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-lg border border-border-subtle bg-canvas-secondary/80 hover:border-border-strong text-text-secondary hover:text-text-primary transition-colors"
              aria-label={`Switch to ${resolvedTheme === 'dark' ? 'Light' : 'Dark'} theme`}
              title={`Switch to ${resolvedTheme === 'dark' ? 'Light' : 'Dark'} theme`}
            >
              {resolvedTheme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-warning" />
              ) : (
                <Moon className="w-4 h-4 text-violet-intelligence" />
              )}
            </button>

            <div className="hidden sm:flex items-center gap-2">
              {isAuthenticated ? (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => navigate('/app/settings?tab=profile')}
                    leftIcon={<UserIcon className="w-3.5 h-3.5" />}
                  >
                    Account
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => navigate('/app')}
                    rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                  >
                    Launch Console
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => navigate('/login')}
                  >
                    Sign In
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => navigate('/register')}
                    rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                  >
                    Create Account
                  </Button>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden p-2 rounded-lg border border-border-subtle bg-canvas-secondary text-text-secondary hover:text-text-primary"
              aria-label="Toggle public menu"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Dropdown Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-b border-border-subtle bg-canvas-primary px-4 py-4 space-y-3 shadow-panel">
            <div className="grid grid-cols-2 gap-2">
              {navLinks.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="px-3 py-2 rounded-lg text-sm font-medium text-text-secondary hover:text-text-primary hover:bg-canvas-secondary"
                >
                  {item.label}
                </a>
              ))}
            </div>
            <div className="pt-2 border-t border-border-subtle flex items-center gap-2">
              {isAuthenticated ? (
                <>
                  <Button variant="outline" size="sm" className="flex-1" onClick={() => navigate('/app/settings?tab=profile')}>
                    Account
                  </Button>
                  <Button variant="primary" size="sm" className="flex-1" onClick={() => navigate('/app')}>
                    Launch Console
                  </Button>
                </>
              ) : (
                <>
                  <Button variant="outline" size="sm" className="flex-1" onClick={() => navigate('/login')}>
                    Sign In
                  </Button>
                  <Button variant="primary" size="sm" className="flex-1" onClick={() => navigate('/register')}>
                    Create Account
                  </Button>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      {/* ── Section 0: Immersive Hero Section ────────────────────────────────── */}
      <section className="relative pt-14 pb-20 sm:pt-20 sm:pb-28 px-4 sm:px-6 max-w-7xl mx-auto">
        <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-6 space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-violet-intelligence/30 bg-violet-intelligence/10 text-violet-intelligence text-xs font-medium">
              <Sparkles className="w-3.5 h-3.5" />
              <span>AI-Driven &amp; Explainable IoT Network Defense</span>
            </div>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.5rem] font-bold tracking-tight text-text-primary leading-[1.08]">
              Intelligence that sees{' '}
              <span className="bg-gradient-to-r from-violet-intelligence via-cyan-electric to-emerald-signal bg-clip-text text-transparent">
                beyond the threat.
              </span>
            </h1>

            <p className="text-base sm:text-lg text-text-secondary leading-relaxed max-w-xl">
              Detect, understand and respond to IoT cybersecurity threats using machine learning, explainable AI and coordinated multi-agent intelligence.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-1">
              <a
                href="#platform"
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg kronos-btn-primary font-semibold text-sm shadow-obsidian-glow hover:brightness-110 transition-all"
              >
                <span>Explore Platform</span>
                <ChevronRight className="w-4 h-4" />
              </a>
              <Button
                variant="outline"
                size="lg"
                onClick={() => navigate(isAuthenticated ? '/app' : '/login')}
                leftIcon={<Terminal className="w-4 h-4 text-violet-intelligence" />}
              >
                Launch Console
              </Button>
            </div>

            <div className="pt-4 grid grid-cols-1 sm:grid-cols-3 gap-3 border-t border-border-subtle/80 text-xs text-text-secondary">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-signal shrink-0" />
                <span>Plain-English alert explanations</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-cyan-electric shrink-0" />
                <span>Safety-checked mitigation &amp; undo</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-violet-intelligence shrink-0" />
                <span>Built for real IoT traffic flows</span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <HeroNetworkCanvas />
          </div>
        </div>
      </section>

      {/* ── Section 1: Introduction to KRONOS ────────────────────────────────── */}
      <section id="platform" className="py-16 sm:py-20 px-4 sm:px-6 max-w-7xl mx-auto border-t border-border-subtle/70">
        <div className="grid lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-5 space-y-3">
            <Badge variant="violet">01 · What is KRONOS?</Badge>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-text-primary">
              A clear security teammate for connected device networks.
            </h2>
          </div>
          <div className="lg:col-span-7 space-y-4 text-sm sm:text-base text-text-secondary leading-relaxed">
            <p>
              Modern homes, campuses, and labs rely on dozens of small connected devices — security cameras, smart plugs, sensors, and edge gateways. Unlike laptops or servers, these devices cannot run heavy antivirus software.
            </p>
            <p>
              KRONOS observes summarized network activity on your local network, spots unusual behavior using calibrated machine learning, translates technical scores into understandable explanations, and helps authorized operators respond safely without accidentally disrupting normal devices.
            </p>
          </div>
        </div>
      </section>

      {/* ── Section 2: The IoT Cybersecurity Problem ─────────────────────────── */}
      <section className="py-16 sm:py-20 px-4 sm:px-6 max-w-7xl mx-auto border-t border-border-subtle/70">
        <div className="max-w-3xl mb-10 space-y-2.5">
          <Badge variant="amber">02 · The IoT Challenge</Badge>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-text-primary">
            Why protecting smart devices takes more than a static firewall
          </h2>
          <p className="text-sm sm:text-base text-text-secondary">
            Connected devices leave distinct gaps that traditional tools either miss or struggle to explain clearly.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          <Card className="p-6 space-y-3">
            <div className="w-10 h-10 rounded-xl bg-violet-intelligence/12 text-violet-intelligence flex items-center justify-center">
              <Cpu className="w-5 h-5" />
            </div>
            <h3 className="font-display text-base font-semibold text-text-primary">Minimal On-Device Protection</h3>
            <p className="text-sm text-text-secondary leading-relaxed">
              Cameras and sensors are built for low power consumption. They rarely receive rapid security updates and cannot host traditional endpoint scanners.
            </p>
          </Card>
          <Card className="p-6 space-y-3">
            <div className="w-10 h-10 rounded-xl bg-crimson-threat/12 text-crimson-threat flex items-center justify-center">
              <Activity className="w-5 h-5" />
            </div>
            <h3 className="font-display text-base font-semibold text-text-primary">Fast Automated Attacks</h3>
            <p className="text-sm text-text-secondary leading-relaxed">
              Botnets scan networks automatically, test weak defaults, and turn hijacked IoT endpoints into traffic-flooding relays before manual log review can catch up.
            </p>
          </Card>
          <Card className="p-6 space-y-3">
            <div className="w-10 h-10 rounded-xl bg-cyan-electric/12 text-cyan-electric flex items-center justify-center">
              <HelpCircle className="w-5 h-5" />
            </div>
            <h3 className="font-display text-base font-semibold text-text-primary">Confusing Black-Box Alerts</h3>
            <p className="text-sm text-text-secondary leading-relaxed">
              Many AI tools output a mysterious alert with no clear reason why — leaving operators unsure whether a camera is under attack or simply streaming HD video.
            </p>
          </Card>
        </div>
      </section>

      {/* ── Section 3: Detect, Understand and Respond ────────────────────────── */}
      <section className="py-16 sm:py-20 px-4 sm:px-6 max-w-7xl mx-auto border-t border-border-subtle/70">
        <div className="max-w-3xl mb-10 space-y-2.5">
          <Badge variant="cyan">03 · Core Workflow</Badge>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-text-primary">
            Detect, Understand and Respond in three clear stages
          </h2>
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          {[
            {
              num: 'Step 1',
              title: 'Detect',
              icon: Radio,
              accent: 'text-cyan-electric bg-cyan-electric/12',
              text: 'Watches summarized network conversations and flags abnormal surges, scans, or suspicious botnet patterns using two-stage XGBoost models.',
            },
            {
              num: 'Step 2',
              title: 'Understand',
              icon: Sparkles,
              accent: 'text-violet-intelligence bg-violet-intelligence/12',
              text: 'Shows exactly which network measurements triggered the alert via TreeSHAP, enriched with documented threat guidance and plain-language summaries.',
            },
            {
              num: 'Step 3',
              title: 'Respond',
              icon: ShieldCheck,
              accent: 'text-emerald-signal bg-emerald-signal/12',
              text: 'Validates safety guardrails first, lets an authorized operator review and approve containment, records audit logs, and supports safe rollback.',
            },
          ].map((item) => {
            const Icon = item.icon
            return (
              <Card key={item.title} className="p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${item.accent}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-mono font-semibold text-text-muted">{item.num}</span>
                </div>
                <h3 className="font-display text-lg font-bold text-text-primary">{item.title}</h3>
                <p className="text-sm text-text-secondary leading-relaxed">{item.text}</p>
              </Card>
            )
          })}
        </div>
      </section>

      {/* ── Section 4: Interactive System Architecture ───────────────────────── */}
      <section id="architecture" className="py-16 sm:py-20 px-4 sm:px-6 max-w-7xl mx-auto border-t border-border-subtle/70">
        <div className="max-w-3xl mb-10 space-y-2.5">
          <Badge variant="violet">04 · System Architecture</Badge>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-text-primary">
            Explore how telemetry moves through KRONOS
          </h2>
          <p className="text-sm sm:text-base text-text-secondary">
            Click any stage below to see both the plain-English purpose and how the engineering pipeline handles it.
          </p>
        </div>

        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 space-y-2.5">
            {archSteps.map((st, idx) => (
              <button
                key={st.step}
                type="button"
                onClick={() => setArchStep(idx)}
                className={`w-full text-left p-4 rounded-xl border transition-all flex items-center justify-between gap-3 ${
                  archStep === idx
                    ? 'bg-canvas-primary border-violet-intelligence shadow-violet-glow'
                    : 'bg-canvas-secondary/70 border-border-subtle hover:border-border-strong'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-8 h-8 rounded-lg font-mono text-xs font-bold flex items-center justify-center shrink-0 ${
                      archStep === idx
                        ? 'kronos-btn-primary'
                        : 'bg-canvas-elevated text-text-secondary'
                    }`}
                  >
                    {st.step}
                  </span>
                  <span className="font-display text-sm font-semibold text-text-primary truncate">
                    {st.title}
                  </span>
                </div>
                <ChevronRight className="w-4 h-4 text-text-muted shrink-0" />
              </button>
            ))}
          </div>

          <Card className="lg:col-span-7 p-6 sm:p-8 space-y-5">
            <div className="flex items-center justify-between gap-3 border-b border-border-subtle pb-4">
              <div>
                <span className="text-xs font-mono text-violet-intelligence uppercase tracking-wider">
                  Stage {archSteps[archStep].step}
                </span>
                <h3 className="font-display text-xl font-bold text-text-primary mt-0.5">
                  {archSteps[archStep].title}
                </h3>
              </div>
              <Badge variant="cyan">{archSteps[archStep].badge}</Badge>
            </div>

            <div className="p-4 rounded-xl bg-canvas-secondary border border-border-subtle space-y-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-violet-intelligence">
                In plain words
              </span>
              <p className="text-sm sm:text-base font-medium text-text-primary">
                {archSteps[archStep].plain}
              </p>
            </div>

            <p className="text-sm text-text-secondary leading-relaxed">
              {archSteps[archStep].detail}
            </p>
          </Card>
        </div>
      </section>

      {/* ── Section 5: Two-Stage XGBoost Detection ───────────────────────────── */}
      <section id="technology" className="py-16 sm:py-20 px-4 sm:px-6 max-w-7xl mx-auto border-t border-border-subtle/70">
        <div className="grid lg:grid-cols-2 gap-10 items-center">
          <div className="space-y-4">
            <Badge variant="cyan">05 · Two-Stage Machine Learning</Badge>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-text-primary">
              Fast screening first, specialist classification second
            </h2>
            <p className="text-sm sm:text-base text-text-secondary leading-relaxed">
              Instead of forcing every normal packet summary through a heavy multi-class model, KRONOS splits detection into two focused XGBoost classifiers trained on the CICIoT2023 feature schema.
            </p>
          </div>

          <div className="space-y-4">
            <Card className="p-5 flex gap-4">
              <div className="w-10 h-10 rounded-xl bg-cyan-electric/12 text-cyan-electric font-mono font-bold text-sm flex items-center justify-center shrink-0">
                S1
              </div>
              <div className="space-y-1">
                <h3 className="font-display text-base font-semibold text-text-primary">Stage 1 · Normal vs. Suspicious Filter</h3>
                <p className="text-sm text-text-secondary leading-relaxed">
                  Quickly checks the 39 flow properties to tell benign background device check-ins apart from anomalous traffic. Benign flows complete quietly without alert noise.
                </p>
              </div>
            </Card>
            <Card className="p-5 flex gap-4">
              <div className="w-10 h-10 rounded-xl bg-violet-intelligence/12 text-violet-intelligence font-mono font-bold text-sm flex items-center justify-center shrink-0">
                S2
              </div>
              <div className="space-y-1">
                <h3 className="font-display text-base font-semibold text-text-primary">Stage 2 · Specific Attack Classifier</h3>
                <p className="text-sm text-text-secondary leading-relaxed">
                  Suspicious flows proceed to the calibrated multi-class classifier to distinguish specific threat families such as SYN floods, UDP floods, Mirai patterns, or port scans.
                </p>
              </div>
            </Card>
          </div>
        </div>
      </section>

      {/* ── Section 6: TreeSHAP Explainable AI ───────────────────────────────── */}
      <section className="py-16 sm:py-20 px-4 sm:px-6 max-w-7xl mx-auto border-t border-border-subtle/70">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-10">
          <div className="max-w-2xl space-y-2.5">
            <Badge variant="emerald">06 · Explainable AI (TreeSHAP)</Badge>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-text-primary">
              Every alert comes with transparent evidence
            </h2>
            <p className="text-sm sm:text-base text-text-secondary">
              Try switching example scenarios below to see how TreeSHAP explains which network measurements pushed a decision toward threat or normal.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'flood', label: 'Network Flood' },
                { id: 'scan', label: 'Port Probe' },
                { id: 'normal', label: 'Normal Device' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setShapScenario(opt.id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors ${
                  shapScenario === opt.id
                    ? 'bg-violet-intelligence/12 border-violet-intelligence text-violet-intelligence font-semibold'
                    : 'bg-canvas-primary border-border-subtle text-text-secondary hover:text-text-primary'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <Card className="p-6 sm:p-8 grid lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-5 space-y-3">
            <span className="text-xs font-mono text-text-muted uppercase tracking-wider">Example Explanation</span>
            <h3 className={`font-display text-xl font-bold ${currentShap.tone}`}>{currentShap.verdict}</h3>
            <p className="text-sm text-text-secondary leading-relaxed">{currentShap.note}</p>
            <p className="text-xs text-text-muted">
              Illustrative educational example showing how positive values increase threat likelihood and negative values support normal traffic.
            </p>
          </div>

          <div className="lg:col-span-7 space-y-4">
            {currentShap.bars.map((bar) => (
              <div key={bar.name} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs gap-2">
                  <span className="font-semibold text-text-primary">{bar.name}</span>
                  <span className={`font-mono font-bold ${bar.risk ? 'text-crimson-threat' : 'text-emerald-signal'}`}>
                    {bar.val}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-canvas-secondary overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      bar.risk ? 'bg-crimson-threat' : 'bg-emerald-signal'
                    }`}
                    style={{ width: bar.width }}
                  />
                </div>
                <p className="text-xs text-text-muted">{bar.reason}</p>
              </div>
            ))}
          </div>
        </Card>
      </section>

      {/* ── Section 7: Six-Agent Cybersecurity Intelligence ──────────────────── */}
      <section className="py-16 sm:py-20 px-4 sm:px-6 max-w-7xl mx-auto border-t border-border-subtle/70">
        <div className="max-w-3xl mb-10 space-y-2.5">
          <Badge variant="violet">07 · Six-Agent Intelligence</Badge>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-text-primary">
            Coordinated specialized checks instead of guesswork
          </h2>
          <p className="text-sm sm:text-base text-text-secondary">
            When a potential threat is detected, six deterministic software agents work sequentially so every conclusion can be audited step by step.
          </p>
        </div>

        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 grid sm:grid-cols-2 lg:grid-cols-1 gap-2">
            {agents.map((ag, idx) => (
              <button
                key={ag.name}
                type="button"
                onClick={() => setActiveAgent(idx)}
                className={`text-left p-3.5 rounded-xl border transition-all flex items-center justify-between gap-2 ${
                  activeAgent === idx
                    ? 'bg-canvas-primary border-violet-intelligence shadow-violet-glow'
                    : 'bg-canvas-secondary/70 border-border-subtle hover:border-border-strong'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Bot className={`w-4 h-4 shrink-0 ${activeAgent === idx ? 'text-violet-intelligence' : 'text-text-muted'}`} />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-text-primary truncate">{ag.name}</div>
                    <div className="text-xs text-text-muted truncate">{ag.subtitle}</div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-text-muted shrink-0" />
              </button>
            ))}
          </div>

          <Card className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-border-subtle pb-4">
                <div>
                  <span className="text-xs font-mono text-violet-intelligence">Agent {activeAgent + 1} of 6</span>
                  <h3 className="font-display text-xl font-bold text-text-primary">{agents[activeAgent].name}</h3>
                </div>
                <Badge variant="emerald">Auditable Trace</Badge>
              </div>
              <p className="text-sm sm:text-base text-text-secondary leading-relaxed">
                {agents[activeAgent].summary}
              </p>
            </div>
            <div className="p-4 rounded-xl bg-canvas-secondary border border-border-subtle flex items-center justify-between text-xs sm:text-sm">
              <span className="text-text-muted font-medium">Primary Output</span>
              <span className="font-semibold text-text-primary">{agents[activeAgent].output}</span>
            </div>
          </Card>
        </div>
      </section>

      {/* ── Section 8 & 9: Threat Knowledge RAG + Real-Time Monitoring ───────── */}
      <section className="py-16 sm:py-20 px-4 sm:px-6 max-w-7xl mx-auto border-t border-border-subtle/70">
        <div className="grid md:grid-cols-2 gap-6">
          <Card className="p-6 sm:p-8 space-y-4">
            <Badge variant="cyan">08 · Threat Knowledge (RAG)</Badge>
            <h3 className="font-display text-xl font-bold text-text-primary">
              Grounded in recognized cybersecurity standards
            </h3>
            <p className="text-sm text-text-secondary leading-relaxed">
              Rather than relying on unverified AI guesses, KRONOS retrieves matching threat definitions and containment guidance from a structured knowledge base aligned with MITRE ATT&amp;CK, NIST, and CISA advisories.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <Badge variant="neutral">MITRE ATT&amp;CK Mapping</Badge>
              <Badge variant="neutral">NIST &amp; CISA Guidance</Badge>
              <Badge variant="neutral">Works Offline</Badge>
            </div>
          </Card>

          <Card className="p-6 sm:p-8 space-y-4">
            <Badge variant="emerald">09 · Live Network Monitoring</Badge>
            <h3 className="font-display text-xl font-bold text-text-primary">
              Real-time observation without reading private payloads
            </h3>
            <p className="text-sm text-text-secondary leading-relaxed">
              Operators select an active network interface and observe live packet rates, bytes, and connection summaries over configurable time windows. Normal device privacy is respected by analyzing statistical flow metadata.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <Badge variant="neutral">Interface Selection</Badge>
              <Badge variant="neutral">Live Server Events</Badge>
              <Badge variant="neutral">Remote Device Support</Badge>
            </div>
          </Card>
        </div>
      </section>

      {/* ── Section 10 & 11: AI Assistant & Intelligent Incident Response ────── */}
      <section id="solutions" className="py-16 sm:py-20 px-4 sm:px-6 max-w-7xl mx-auto border-t border-border-subtle/70">
        <div className="grid lg:grid-cols-2 gap-6">
          <Card className="p-6 sm:p-8 space-y-4">
            <div className="flex items-center gap-2.5 text-violet-intelligence">
              <MessageSquare className="w-5 h-5" />
              <span className="text-xs font-mono uppercase tracking-wider font-semibold">10 · AI Cybersecurity Assistant</span>
            </div>
            <h3 className="font-display text-xl font-bold text-text-primary">
              Ask plain-English questions inside every page
            </h3>
            <p className="text-sm text-text-secondary leading-relaxed">
              Unsure what an alert or technical phrase means? The built-in AI assistant reads your current KRONOS incident telemetry and knowledge base to explain incidents, affected devices, and recommended actions — even when operating purely offline.
            </p>
            <div className="p-4 rounded-xl bg-canvas-secondary border border-border-subtle space-y-2 text-xs">
              <div className="font-semibold text-text-primary">Example question:</div>
              <div className="text-violet-intelligence">&ldquo;Why was device 192.168.1.45 flagged and is it safe to block it?&rdquo;</div>
              <div className="text-text-secondary">
                Answers summarize the measured flow spikes, safety check result, and reversible response steps.
              </div>
            </div>
          </Card>

          <Card className="p-6 sm:p-8 space-y-4">
            <div className="flex items-center gap-2.5 text-emerald-signal">
              <RotateCcw className="w-5 h-5" />
              <span className="text-xs font-mono uppercase tracking-wider font-semibold">11 · Safe Incident Response</span>
            </div>
            <h3 className="font-display text-xl font-bold text-text-primary">
              Human approval, gateway guardrails &amp; full rollback
            </h3>
            <p className="text-sm text-text-secondary leading-relaxed">
              Containment rules never take over blindly. Analysts review recommendations, track incident statuses (Investigating, Resolved, Dismissed), attach notes, apply guarded firewall containment, and undo rules cleanly whenever needed.
            </p>
            <div className="grid grid-cols-2 gap-3 pt-1 text-xs">
              <div className="p-3 rounded-lg bg-canvas-secondary border border-border-subtle">
                <span className="font-semibold text-text-primary block">Router Protection</span>
                <span className="text-text-muted">Prevents blocking default gateways</span>
              </div>
              <div className="p-3 rounded-lg bg-canvas-secondary border border-border-subtle">
                <span className="font-semibold text-text-primary block">Full Audit Trail</span>
                <span className="text-text-muted">Logs every action and rollback</span>
              </div>
            </div>
          </Card>
        </div>
      </section>

      {/* ── Section 12: Research and Evaluation ──────────────────────────────── */}
      <section id="research" className="py-16 sm:py-20 px-4 sm:px-6 max-w-7xl mx-auto border-t border-border-subtle/70">
        <div className="max-w-3xl mb-10 space-y-2.5">
          <Badge variant="amber">12 · Research &amp; Evaluation</Badge>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-text-primary">
            Designed for transparent academic demonstration &amp; reproducibility
          </h2>
          <p className="text-sm sm:text-base text-text-secondary">
            KRONOS clearly separates live network observations from controlled research utilities so demonstrations never mix simulated test scenarios with everyday user views.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          <Card className="p-6 space-y-2.5">
            <Database className="w-5 h-5 text-cyan-electric" />
            <h3 className="font-display text-base font-semibold text-text-primary">Standardized Feature Schema</h3>
            <p className="text-sm text-text-secondary leading-relaxed">
              Uses 39 documented CICIoT2023 flow attributes with strict validation on both offline PCAP uploads and live network windows.
            </p>
          </Card>
          <Card className="p-6 space-y-2.5">
            <Laptop className="w-5 h-5 text-violet-intelligence" />
            <h3 className="font-display text-base font-semibold text-text-primary">Optional Dual-Machine Lab</h3>
            <p className="text-sm text-text-secondary leading-relaxed">
              Supports authorized local Virtual IoT testing plus an isolated two-laptop pairing package (<code className="font-mono text-xs">remote_iot_lab/</code>) for live demonstrations.
            </p>
          </Card>
          <Card className="p-6 space-y-2.5">
            <FileText className="w-5 h-5 text-emerald-signal" />
            <h3 className="font-display text-base font-semibold text-text-primary">Verifiable PDF Dossiers</h3>
            <p className="text-sm text-text-secondary leading-relaxed">
              Generates downloadable executive and per-incident PDF reports preserving predictions, risk scores, SHAP factors, and containment outcomes.
            </p>
          </Card>
        </div>
      </section>

      {/* ── Section 13: Platform Workspace Preview (Non-sensitive overview) ───── */}
      <section className="py-16 sm:py-20 px-4 sm:px-6 max-w-7xl mx-auto border-t border-border-subtle/70">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
          <div className="space-y-2">
            <Badge variant="cyan">13 · Platform Preview</Badge>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-text-primary">
              Simplified eight-module security console
            </h2>
          </div>
          <div className="flex gap-2">
            {(
              [
                { id: 'overview', label: 'Overview' },
                { id: 'incidents', label: 'Threats & Incidents' },
                { id: 'ai', label: 'AI Intelligence' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setPreviewTab(t.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                  previewTab === t.id
                    ? 'bg-violet-intelligence/12 border-violet-intelligence text-violet-intelligence font-semibold'
                    : 'bg-canvas-primary border-border-subtle text-text-secondary hover:text-text-primary'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <Card className="p-6 sm:p-8 bg-canvas-primary">
          {previewTab === 'overview' && (
            <div className="grid md:grid-cols-3 gap-5">
              <div className="p-4 rounded-xl bg-canvas-secondary border border-border-subtle space-y-2">
                <div className="text-xs font-medium text-text-muted">Security Summary</div>
                <div className="text-sm font-semibold text-text-primary">Status, alerts, and recent events in one view</div>
                <p className="text-xs text-text-secondary">Shows active monitoring health, host readiness, and unread alerts without clutter.</p>
              </div>
              <div className="p-4 rounded-xl bg-canvas-secondary border border-border-subtle space-y-2">
                <div className="text-xs font-medium text-text-muted">System Vitals Tab</div>
                <div className="text-sm font-semibold text-text-primary">Model, packet capture, and resource checks</div>
                <p className="text-xs text-text-secondary">Verifies ML readiness, capture driver availability, CPU/RAM usage, and database health.</p>
              </div>
              <div className="p-4 rounded-xl bg-canvas-secondary border border-border-subtle space-y-2">
                <div className="text-xs font-medium text-text-muted">Recent Activity Feed</div>
                <div className="text-sm font-semibold text-text-primary">Direct one-click investigation links</div>
                <p className="text-xs text-text-secondary">Jump straight from any detected event to its TreeSHAP evidence and safe containment options.</p>
              </div>
            </div>
          )}

          {previewTab === 'incidents' && (
            <div className="grid md:grid-cols-2 gap-5">
              <div className="p-4 rounded-xl bg-canvas-secondary border border-border-subtle space-y-2">
                <div className="text-xs font-medium text-violet-intelligence">Unified Investigation Workspace</div>
                <div className="text-sm font-semibold text-text-primary">Plain summary first, technical evidence on demand</div>
                <p className="text-xs text-text-secondary">
                  Review Stage 1/2 classification, Risk Score, Confidence, and MITRE context immediately — and expand detailed SHAP &amp; agent traces when needed.
                </p>
              </div>
              <div className="p-4 rounded-xl bg-canvas-secondary border border-border-subtle space-y-2">
                <div className="text-xs font-medium text-emerald-signal">Response &amp; Reports Integration</div>
                <div className="text-sm font-semibold text-text-primary">Track notes, containment, and PDF exports</div>
                <p className="text-xs text-text-secondary">
                  Every incident connects seamlessly to Response Center triage controls and downloadable investigation PDFs.
                </p>
              </div>
            </div>
          )}

          {previewTab === 'ai' && (
            <div className="grid md:grid-cols-3 gap-5">
              <div className="p-4 rounded-xl bg-canvas-secondary border border-border-subtle space-y-2">
                <div className="text-xs font-medium text-cyan-electric">Tab 1 · Agents</div>
                <p className="text-xs text-text-secondary">Inspect the 6 cooperative pipeline steps and timing traces per incident.</p>
              </div>
              <div className="p-4 rounded-xl bg-canvas-secondary border border-border-subtle space-y-2">
                <div className="text-xs font-medium text-violet-intelligence">Tab 2 · Models</div>
                <p className="text-xs text-text-secondary">Explore the two-stage XGBoost pipeline, attack taxonomy, and all 39 CICIoT2023 signals.</p>
              </div>
              <div className="p-4 rounded-xl bg-canvas-secondary border border-border-subtle space-y-2">
                <div className="text-xs font-medium text-emerald-signal">Tab 3 · Threat Knowledge</div>
                <p className="text-xs text-text-secondary">Search documented MITRE ATT&amp;CK, NIST, and CISA threat references.</p>
              </div>
            </div>
          )}
        </Card>
      </section>

      {/* ── Section 14: Documentation & Access Roles ─────────────────────────── */}
      <section id="documentation" className="py-16 sm:py-20 px-4 sm:px-6 max-w-7xl mx-auto border-t border-border-subtle/70">
        <div className="max-w-3xl mb-10 space-y-2.5">
          <Badge variant="neutral">14 · Documentation &amp; Governance</Badge>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-text-primary">
            Role-based access &amp; clear operational boundaries
          </h2>
          <p className="text-sm sm:text-base text-text-secondary">
            Every account verifies its email via one-time passcode before signing in, and permissions follow least-privilege roles.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          <Card className="p-6 space-y-2">
            <div className="flex items-center gap-2 text-text-primary font-display font-semibold">
              <Eye className="w-4 h-4 text-cyan-electric" />
              <span>Viewer Role</span>
            </div>
            <p className="text-xs sm:text-sm text-text-secondary">
              Read-only access to dashboards, threat explanations, AI models, threat knowledge, and reports. Cannot alter firewall rules or lab processes.
            </p>
          </Card>
          <Card className="p-6 space-y-2">
            <div className="flex items-center gap-2 text-text-primary font-display font-semibold">
              <Shield className="w-4 h-4 text-violet-intelligence" />
              <span>Analyst Role</span>
            </div>
            <p className="text-xs sm:text-sm text-text-secondary">
              Full monitoring, incident triage, host containment &amp; rollback approvals, device pinning, and research lab access when enabled by an administrator.
            </p>
          </Card>
          <Card className="p-6 space-y-2">
            <div className="flex items-center gap-2 text-text-primary font-display font-semibold">
              <Lock className="w-4 h-4 text-emerald-signal" />
              <span>Administrator Role</span>
            </div>
            <p className="text-xs sm:text-sm text-text-secondary">
              Controls global policy settings including Research / Developer Tools availability, system event broadcasts, and operational governance.
            </p>
          </Card>
        </div>
      </section>

      {/* ── Section 15: Final Call to Action & Professional Footer ───────────── */}
      <section className="py-16 px-4 sm:px-6 max-w-7xl mx-auto">
        <div className="relative rounded-2xl border border-border-strong bg-canvas-primary p-8 sm:p-14 text-center shadow-panel overflow-hidden">
          <div className="absolute inset-0 aurora-gradient opacity-60 pointer-events-none" />
          <div className="relative max-w-2xl mx-auto space-y-5">
            <h2 className="font-display text-2xl sm:text-4xl font-bold text-text-primary">
              Ready to protect your IoT network with clarity?
            </h2>
            <p className="text-sm sm:text-base text-text-secondary">
              Sign in to the Command Center or create a verified operator account to inspect devices, real-time monitoring, and explainable incident intelligence.
            </p>
            <div className="pt-2 flex flex-wrap justify-center gap-3">
              {isAuthenticated ? (
                <Button variant="primary" size="lg" onClick={() => navigate('/app')} rightIcon={<ArrowRight className="w-4 h-4" />}>
                  Launch Console
                </Button>
              ) : (
                <>
                  <Button variant="primary" size="lg" onClick={() => navigate('/register')} rightIcon={<ArrowRight className="w-4 h-4" />}>
                    Create Account
                  </Button>
                  <Button variant="outline" size="lg" onClick={() => navigate('/login')}>
                    Sign In
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-border-subtle bg-canvas-primary/70 py-10 px-4 sm:px-6 mt-8">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-text-muted">
          <div className="flex items-center gap-2.5">
            <KronosSymbol className="w-5 h-5 text-violet-intelligence" />
            <span className="font-display font-bold text-text-primary tracking-wide">KRONOS</span>
            <span>· Explainable Multi-Agent IoT Cybersecurity Platform</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            {navLinks.map((l) => (
              <a key={l.href} href={l.href} className="hover:text-text-primary transition-colors">
                {l.label}
              </a>
            ))}
          </div>
          <div>&copy; 2026 KRONOS Research Project</div>
        </div>
      </footer>
    </div>
  )
}

export default LandingPage
