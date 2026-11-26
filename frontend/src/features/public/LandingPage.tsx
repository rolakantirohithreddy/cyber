import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion, useReducedMotion } from 'framer-motion'
import {
  ArrowRight,
  BrainCircuit,
  Camera,
  CheckCircle2,
  Eye,
  FileText,
  Layers,
  MessageSquareText,
  Network,
  Radio,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Wifi,
} from 'lucide-react'
import { PublicNavbar } from '@/components/public/PublicNavbar'
import { PublicFooter } from '@/components/public/PublicFooter'
import { ArchitectureDiagram } from '@/components/public/ArchitectureDiagram'
import { Button } from '@/components/ui/Button'
import { PrismIntelligenceOrb } from '@/assets/brand/PrismArtwork'
import { HeroArtwork } from './HeroArtwork'
import { useAuthStore } from '@/stores/authStore'
import { cn } from '@/utils/cn'

const SIX_AGENTS = [
  {
    name: 'Threat Retrieval (RAG)',
    color: '#7038F5',
    bg: 'rgba(112, 56, 245, 0.14)',
    role: 'Matches attacks against verified MITRE ATT&CK, NIST SP 800-82, and CISA guidance.',
  },
  {
    name: 'Evidence Interpreter',
    color: '#50B5A4',
    bg: 'rgba(80, 181, 164, 0.16)',
    role: 'Turns mathematical TreeSHAP feature scores into plain sentences anyone can follow.',
  },
  {
    name: 'Risk & Priority Scorer',
    color: '#FFA477',
    bg: 'rgba(255, 164, 119, 0.22)',
    role: 'Combines Stage 1 anomaly probability, Stage 2 specificity, and uncertainty.',
  },
  {
    name: 'Mitigation Planner',
    color: '#43AFE4',
    bg: 'rgba(67, 175, 228, 0.16)',
    role: 'Suggests proportional, reversible containment actions tailored to the IoT device.',
  },
  {
    name: 'Safety Validation Guard',
    color: '#94CD54',
    bg: 'rgba(148, 205, 84, 0.20)',
    role: 'Blocks unsafe recommendations such as locking out core network gateways.',
  },
  {
    name: 'Executive Reporter',
    color: '#EF72C8',
    bg: 'rgba(239, 114, 200, 0.16)',
    role: 'Generates structured incident summaries and audit-ready PDF reports.',
  },
]

const PREVIEW_TABS = [
  {
    id: 'overview',
    label: 'PRISM Overview',
    title: 'Clear operational summary at a glance',
    description:
      'Instead of walls of confusing counters, KRONOS PRISM groups network vitality, detected threats, attack breakdown charts, and plain-English incidents in one calm workspace.',
    bullets: [
      'Colourful violet, mint, peach, and lime metric tiles',
      'Weekly / session rounded attack breakdown bar charts',
      'Live event stream notifications linking straight to investigations',
    ],
  },
  {
    id: 'explain',
    label: 'SHAP & 6 Agents',
    title: 'Understand why the model flagged traffic',
    description:
      'Every suspicious detection starts with plain-English takeaways—what happened, which device was affected, how confident Stage 1 & Stage 2 are, and what to do next.',
    bullets: [
      'Two-stage XGBoost probabilities alongside TreeSHAP feature bars',
      'Side-by-side timeline of all six cooperating AI agents',
      'Grounded MITRE & NIST advisories without black-box guesses',
    ],
  },
  {
    id: 'cameralab',
    label: 'Virtual Camera Lab',
    title: 'Hands-on testing with real local HTTP traffic',
    description:
      'Administrators can spin up an isolated loopback IP Security Camera and trigger real benign HTTP snapshots or replay verified attacks using interactive TryHackMe-style terminals.',
    bullets: [
      'Single Virtual IP Security Camera running cleanly on 127.0.0.1',
      'Strictly allowlisted kronos-lab CLI with full command history',
      'Authentic ML classification—never fabricated detections',
    ],
  },
] as const

export const LandingPage: React.FC = () => {
  const navigate = useNavigate()
  const { token } = useAuthStore()
  const prefersReducedMotion = useReducedMotion()
  const [previewTab, setPreviewTab] = useState<'overview' | 'explain' | 'cameralab'>('overview')

  const launchRoute = token ? '/app' : '/login'

  const revealProps = prefersReducedMotion
    ? {}
    : {
        initial: { opacity: 0, y: 18 },
        whileInView: { opacity: 1, y: 0 },
        viewport: { once: true, margin: '-60px' },
        transition: { duration: 0.45, ease: 'easeOut' as const },
      }

  const activePreview = PREVIEW_TABS.find((t) => t.id === previewTab) || PREVIEW_TABS[0]

  const scrollToHowItWorks = () => {
    document.querySelector('#how-it-works')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className="min-h-screen bg-canvas text-text-primary flex flex-col">
      <PublicNavbar />

      <main className="flex-1">
        {/* ── HERO SECTION ─────────────────────────────────────────────────── */}
        <section className="relative overflow-hidden pt-10 pb-16 sm:pt-16 sm:pb-24">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-6 space-y-6">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-canvas-primary border border-border-subtle shadow-sm text-xs font-bold text-violet-intelligence">
                <Sparkles className="w-3.5 h-3.5 text-prism-orchid" />
                <span>Detect. Understand. Respond.</span>
              </div>

              <h1 className="font-display text-4xl sm:text-5xl xl:text-[56px] font-extrabold tracking-tight text-text-primary leading-[1.08]">
                Intelligence beyond threats.
              </h1>

              <p className="text-base sm:text-lg text-text-secondary leading-relaxed max-w-xl">
                KRONOS uses machine learning, explainable AI and coordinated cybersecurity intelligence to detect, understand and respond to threats across connected IoT environments.
              </p>

              <div className="flex flex-wrap items-center gap-3.5 pt-2">
                <Button
                  size="lg"
                  variant="primary"
                  onClick={scrollToHowItWorks}
                  rightIcon={<ArrowRight className="w-4 h-4" />}
                >
                  Explore KRONOS
                </Button>
                <Button
                  size="lg"
                  variant="secondary"
                  onClick={() => navigate(launchRoute)}
                >
                  Launch Console
                </Button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-4 border-t border-border-subtle">
                <div>
                  <p className="font-display text-xl font-extrabold text-text-primary">Two-Stage</p>
                  <p className="text-xs text-text-secondary">XGBoost + 33 Attack Types</p>
                </div>
                <div>
                  <p className="font-display text-xl font-extrabold text-text-primary">TreeSHAP</p>
                  <p className="text-xs text-text-secondary">Plain-English Attributions</p>
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <p className="font-display text-xl font-extrabold text-text-primary">Human-Safe</p>
                  <p className="text-xs text-text-secondary">Guarded Rollback Actions</p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6">
              <HeroArtwork />
            </div>
          </div>
        </section>

        {/* ── 1. INTRODUCTION TO KRONOS ────────────────────────────────────── */}
        <motion.section id="platform" {...revealProps} className="py-16 sm:py-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="rounded-[28px] bg-canvas-primary border border-border-subtle shadow-prism-card p-8 sm:p-12 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
              <div className="lg:col-span-7 space-y-4">
                <span className="text-xs font-bold uppercase tracking-wider text-violet-intelligence">
                  01 — Meet KRONOS PRISM
                </span>
                <h2 className="font-display text-2xl sm:text-4xl font-extrabold text-text-primary leading-tight">
                  Cybersecurity clarity designed for humans, not just security veterans.
                </h2>
                <p className="text-base text-text-secondary leading-relaxed">
                  Traditional security tools overwhelm operators with cryptic packet hex dumps and silent alerts. KRONOS bridges precision network detection with readable explanations so anyone protecting connected cameras, sensors, and gateways knows what happened and what action makes sense.
                </p>
              </div>
              <div className="lg:col-span-5 grid grid-cols-2 gap-3.5">
                <div className="p-4 rounded-2xl bg-canvas-secondary border border-border-subtle space-y-1.5">
                  <Eye className="w-5 h-5 text-prism-violet" />
                  <p className="font-display text-sm font-bold text-text-primary">Full Visibility</p>
                  <p className="text-xs text-text-secondary">Monitor local interfaces, remote telemetry agents, or offline PCAP captures.</p>
                </div>
                <div className="p-4 rounded-2xl bg-canvas-secondary border border-border-subtle space-y-1.5">
                  <Sparkles className="w-5 h-5 text-prism-mint" />
                  <p className="font-display text-sm font-bold text-text-primary">Explainable AI</p>
                  <p className="text-xs text-text-secondary">Every warning lists the exact network signals pushing risk higher.</p>
                </div>
                <div className="p-4 rounded-2xl bg-canvas-secondary border border-border-subtle space-y-1.5">
                  <Network className="w-5 h-5 text-prism-blue" />
                  <p className="font-display text-sm font-bold text-text-primary">Coordinated Agents</p>
                  <p className="text-xs text-text-secondary">Six focused analysis helpers verify risk and threat guidance together.</p>
                </div>
                <div className="p-4 rounded-2xl bg-canvas-secondary border border-border-subtle space-y-1.5">
                  <ShieldCheck className="w-5 h-5 text-prism-lime" />
                  <p className="font-display text-sm font-bold text-text-primary">Reversible Guard</p>
                  <p className="text-xs text-text-secondary">Safety validation prevents accidental gateway lockouts.</p>
                </div>
              </div>
            </div>
          </div>
        </motion.section>

        {/* ── 2. WHY IoT CYBERSECURITY MATTERS ─────────────────────────────── */}
        <motion.section {...revealProps} className="py-12 sm:py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-5 rounded-[28px] prism-banner-violet p-8 sm:p-10 text-white flex flex-col justify-between shadow-prism-violet">
              <div className="space-y-4">
                <span className="inline-block px-3 py-1 rounded-full bg-white/18 text-xs font-bold">
                  02 — Why IoT Security Matters
                </span>
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold leading-tight">
                  Connected cameras and smart hardware rarely run built-in antivirus.
                </h2>
                <p className="text-sm sm:text-base text-white/90 leading-relaxed">
                  Unlike laptops, smart IoT devices cannot install endpoint scanners. Attackers probe exposed ports, hijack default logins, or absorb devices into DDoS botnets while everything still looks normal on the outside.
                </p>
              </div>
              <div className="pt-8 flex items-center gap-3 text-xs font-semibold text-white/90">
                <Camera className="w-5 h-5 shrink-0" />
                <span>Network-level observation protects devices from the wire out.</span>
              </div>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="rounded-[24px] bg-canvas-primary border border-border-subtle shadow-prism-card p-6 space-y-2.5">
                <span className="inline-block w-9 h-9 rounded-xl bg-prism-peach/22 text-amber-warning flex items-center justify-center font-bold">
                  01
                </span>
                <h3 className="font-display text-lg font-bold text-text-primary">Silent Botnet Conscription</h3>
                <p className="text-sm text-text-secondary leading-relaxed">
                  Compromised IoT hardware can flood targets using Mirai-style UDP or GRE streams without alerting household or facility operators.
                </p>
              </div>
              <div className="rounded-[24px] bg-canvas-primary border border-border-subtle shadow-prism-card p-6 space-y-2.5">
                <span className="inline-block w-9 h-9 rounded-xl bg-prism-violet/14 text-violet-intelligence flex items-center justify-center font-bold">
                  02
                </span>
                <h3 className="font-display text-lg font-bold text-text-primary">Continuous Port Probing</h3>
                <p className="text-sm text-text-secondary leading-relaxed">
                  Automated scanners sweep local networks looking for unpatched camera feeds, Telnet prompts, or open administrative interfaces.
                </p>
              </div>
              <div className="rounded-[24px] bg-canvas-primary border border-border-subtle shadow-prism-card p-6 space-y-2.5 sm:col-span-2">
                <span className="inline-block w-9 h-9 rounded-xl bg-prism-mint/18 text-emerald-signal flex items-center justify-center font-bold">
                  03
                </span>
                <h3 className="font-display text-lg font-bold text-text-primary">Alert Fatigue vs. Actionable Clarity</h3>
                <p className="text-sm text-text-secondary leading-relaxed">
                  Without explainable context, teams ignore warnings or guess blindly. KRONOS pairs fast flow classification with plain-language root causes so responses are confident and safe.
                </p>
              </div>
            </div>
          </div>
        </motion.section>

        {/* ── 3. DETECT, UNDERSTAND AND RESPOND ────────────────────────────── */}
        <motion.section {...revealProps} className="py-12 sm:py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="max-w-2xl space-y-2">
              <span className="text-xs font-bold uppercase tracking-wider text-violet-intelligence">
                03 — The KRONOS Workflow
              </span>
              <h2 className="font-display text-2xl sm:text-4xl font-extrabold text-text-primary">
                Detect. Understand. Respond.
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="rounded-[24px] prism-metric-violet text-white p-7 space-y-4 shadow-prism-violet">
                <Radio className="w-7 h-7" />
                <h3 className="font-display text-2xl font-bold">Detect</h3>
                <p className="text-sm text-white/90 leading-relaxed">
                  Capture live packet metadata or uploaded PCAPs, compute 39 flow signals, and screen traffic in milliseconds with two-stage XGBoost.
                </p>
              </div>

              <div className="rounded-[24px] prism-metric-mint text-white p-7 space-y-4 shadow-prism-card">
                <BrainCircuit className="w-7 h-7" />
                <h3 className="font-display text-2xl font-bold">Understand</h3>
                <p className="text-sm text-white/95 leading-relaxed">
                  Run deterministic TreeSHAP attributions alongside 6 cooperating agents and MITRE/NIST knowledge to explain exactly why a threat surfaced.
                </p>
              </div>

              <div className="rounded-[24px] prism-metric-peach text-[#202031] p-7 space-y-4 shadow-prism-card">
                <ShieldCheck className="w-7 h-7" />
                <h3 className="font-display text-2xl font-bold">Respond</h3>
                <p className="text-sm text-[#202031]/90 leading-relaxed">
                  Review safety-checked remediation playbooks, apply guarded host isolation when needed, and roll back any action with full audit logs.
                </p>
              </div>
            </div>
          </div>
        </motion.section>

        {/* ── 4. INTERACTIVE SYSTEM ARCHITECTURE ───────────────────────────── */}
        <motion.section id="how-it-works" {...revealProps} className="py-16 sm:py-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="max-w-3xl space-y-2.5">
              <span className="text-xs font-bold uppercase tracking-wider text-violet-intelligence">
                04 — Interactive System Architecture
              </span>
              <h2 className="font-display text-2xl sm:text-4xl font-extrabold text-text-primary">
                Follow a network packet from smart camera to verified defense.
              </h2>
              <p className="text-base text-text-secondary">
                Click any stage along the pipeline to inspect what happens behind the scenes in plain language.
              </p>
            </div>

            <ArchitectureDiagram />
          </div>
        </motion.section>

        {/* ── 5 & 6. TWO-STAGE XGBOOST + TREESHAP EXPLAINABILITY ───────────── */}
        <motion.section id="technology" {...revealProps} className="py-12 sm:py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* 5. Two-Stage XGBoost Detection */}
            <div className="lg:col-span-6 rounded-[26px] bg-canvas-primary border border-border-subtle shadow-prism-card p-8 space-y-6">
              <div className="space-y-2">
                <span className="text-xs font-bold uppercase tracking-wider text-violet-intelligence">
                  05 — Two-Stage XGBoost Detection
                </span>
                <h2 className="font-display text-2xl font-extrabold text-text-primary">
                  Coarse screening first, fine-grained attack classification second.
                </h2>
                <p className="text-sm text-text-secondary leading-relaxed">
                  Splitting detection into two dedicated gradient-boosted stages keeps everyday benign traffic fast while giving malicious traffic full 33-class precision.
                </p>
              </div>

              <div className="space-y-3">
                <div className="p-4 rounded-2xl bg-canvas-secondary border border-border-subtle flex items-start gap-3.5">
                  <div className="w-9 h-9 rounded-xl bg-prism-violet text-white flex items-center justify-center font-bold text-sm shrink-0">
                    S1
                  </div>
                  <div>
                    <h3 className="font-display text-sm font-bold text-text-primary">
                      Stage 1 — Binary Benign vs. Attack Gate
                    </h3>
                    <p className="text-xs text-text-secondary mt-1 leading-relaxed">
                      Screens all 39 flow features immediately. Verified normal traffic closes gracefully on the fast path without polluting incident queues.
                    </p>
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-canvas-secondary border border-border-subtle flex items-start gap-3.5">
                  <div className="w-9 h-9 rounded-xl bg-prism-blue text-white flex items-center justify-center font-bold text-sm shrink-0">
                    S2
                  </div>
                  <div>
                    <h3 className="font-display text-sm font-bold text-text-primary">
                      Stage 2 — 33-Class Attack Specialist
                    </h3>
                    <p className="text-xs text-text-secondary mt-1 leading-relaxed">
                      Identifies specific attack vectors such as DDoS-SYN_Flood, DDoS-UDP_Flood, Mirai-greeth_flood, and Recon-PortScan.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* 6. Explainable AI Using TreeSHAP */}
            <div className="lg:col-span-6 rounded-[26px] bg-canvas-primary border border-border-subtle shadow-prism-card p-8 space-y-6">
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-emerald-signal">
                    06 — Explainable AI (TreeSHAP)
                  </span>
                  <h2 className="font-display text-2xl font-extrabold text-text-primary">
                    See which signals pushed a score up or down.
                  </h2>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-canvas-secondary border border-border-subtle text-[11px] font-semibold text-text-secondary shrink-0">
                  Illustrative Example
                </span>
              </div>

              <p className="text-sm text-text-secondary leading-relaxed">
                For every suspicious flow, TreeSHAP breaks the model decision into positive (threat-increasing) and negative (reassuring) traffic feature contributions.
              </p>

              {/* Accessible Diverging Bar Preview */}
              <div className="space-y-3 p-4 rounded-2xl bg-canvas-secondary border border-border-subtle">
                <div className="space-y-1">
                  <div className="flex justify-between text-xs font-semibold">
                    <span className="text-text-primary">Rate (packets per second)</span>
                    <span className="text-crimson-threat">+0.42 Threat Signal</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-canvas-primary overflow-hidden">
                    <div className="h-full w-[82%] rounded-full bg-gradient-to-r from-[#EF72C8] to-[#C93048]" />
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-xs font-semibold">
                    <span className="text-text-primary">SYN Count / Flag Burst</span>
                    <span className="text-amber-warning">+0.31 Threat Signal</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-canvas-primary overflow-hidden">
                    <div className="h-full w-[64%] rounded-full bg-gradient-to-r from-[#FFA477] to-[#D97706]" />
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-xs font-semibold">
                    <span className="text-text-primary">HTTPS Session Flag</span>
                    <span className="text-emerald-signal">-0.14 Normal Pattern</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-canvas-primary overflow-hidden">
                    <div className="h-full w-[32%] rounded-full bg-[#50B5A4]" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </motion.section>

        {/* ── 7. SIX-AGENT CYBERSECURITY INTELLIGENCE ──────────────────────── */}
        <motion.section {...revealProps} className="py-12 sm:py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <div className="max-w-2xl space-y-2">
                <span className="text-xs font-bold uppercase tracking-wider text-violet-intelligence">
                  07 — Six-Agent Intelligence Pipeline
                </span>
                <h2 className="font-display text-2xl sm:text-4xl font-extrabold text-text-primary">
                  Six specialist AI roles working in a transparent sequence.
                </h2>
              </div>
              <p className="text-sm text-text-secondary max-w-md">
                RAG Threat Lookup and SHAP Evidence Interpretation run in parallel first, followed cleanly by Risk, Mitigation, Validation, and Reporting.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {SIX_AGENTS.map((agent, idx) => (
                <div
                  key={agent.name}
                  className="rounded-[22px] bg-canvas-primary border border-border-subtle shadow-prism-card p-6 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span
                      className="px-3 py-1 rounded-full text-xs font-bold"
                      style={{ backgroundColor: agent.bg, color: agent.color }}
                    >
                      Agent 0{idx + 1}
                    </span>
                    <Layers className="w-4 h-4 text-text-muted" />
                  </div>
                  <h3 className="font-display text-lg font-bold text-text-primary">{agent.name}</h3>
                  <p className="text-sm text-text-secondary leading-relaxed">{agent.role}</p>
                </div>
              ))}
            </div>
          </div>
        </motion.section>

        {/* ── 8, 9 & 10. MONITORING, AI ASSISTANT, SAFE MITIGATION ─────────── */}
        <motion.section {...revealProps} className="py-12 sm:py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* 8. Real-Time Network Monitoring (Dark Charcoal Anchor Card) */}
            <div className="lg:col-span-5 rounded-[26px] bg-[#191923] text-[#F5F3FF] border border-[#2C2C3E] p-8 flex flex-col justify-between space-y-6">
              <div className="space-y-3">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#232332] text-[#43AFE4] text-xs font-bold">
                  <Wifi className="w-3.5 h-3.5" />
                  08 — Real-Time Monitoring
                </span>
                <h3 className="font-display text-2xl font-extrabold text-white">
                  Live wire observation with honest source tracking.
                </h3>
                <p className="text-sm text-[#B6B5CC] leading-relaxed">
                  Powered by Scapy &amp; Npcap on Windows, remote pairing telemetry agents, and the Virtual Camera Lab—always showing clearly whether packets come from local capture, remote stations, or sandboxed testing.
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-[#232332] border border-[#2C2C3E] space-y-2 text-xs text-[#D6D4EC]">
                <div className="flex justify-between">
                  <span>Capture Transport</span>
                  <span className="font-semibold text-[#50B5A4]">Scapy + Npcap + SSE</span>
                </div>
                <div className="flex justify-between">
                  <span>Flow Windows</span>
                  <span className="font-semibold text-[#8657FF]">39 Extracted Features</span>
                </div>
                <div className="flex justify-between">
                  <span>Remote Support</span>
                  <span className="font-semibold text-[#FFA477]">Pairing Code Onboarding</span>
                </div>
              </div>
            </div>

            {/* 9 & 10 Right Stack */}
            <div className="lg:col-span-7 flex flex-col gap-6">
              {/* 9. AI Cybersecurity Assistant */}
              <div className="rounded-[26px] bg-canvas-primary border border-border-subtle shadow-prism-card p-7 grid grid-cols-1 sm:grid-cols-12 gap-5 items-center">
                <div className="sm:col-span-7 space-y-2.5">
                  <span className="text-xs font-bold uppercase tracking-wider text-violet-intelligence">
                    09 — AI Cybersecurity Assistant
                  </span>
                  <h3 className="font-display text-xl font-bold text-text-primary">
                    Ask natural questions about alerts and next steps.
                  </h3>
                  <p className="text-sm text-text-secondary leading-relaxed">
                    Uses Gemini AI when configured and falls back gracefully to deterministic local SOC reasoning whenever cloud keys are offline—clearly displaying the active provider mode.
                  </p>
                </div>
                <div className="sm:col-span-5 rounded-2xl bg-canvas-secondary border border-border-subtle p-4 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-violet-intelligence">
                    <MessageSquareText className="w-4 h-4" />
                    <span>Explain Incident #104</span>
                  </div>
                  <p className="text-xs text-text-secondary leading-relaxed">
                    “A burst of TCP SYN requests targeted port 18101 without finishing handshakes. Recommended: confirm device status and review containment.”
                  </p>
                </div>
              </div>

              {/* 10. Intelligent Mitigation & Response */}
              <div className="rounded-[26px] bg-canvas-primary border border-border-subtle shadow-prism-card p-7 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
                <div className="space-y-2.5">
                  <span className="text-xs font-bold uppercase tracking-wider text-emerald-signal">
                    10 — Guarded Mitigation &amp; Rollback
                  </span>
                  <h3 className="font-display text-xl font-bold text-text-primary">
                    Safe human confirmation before touching any firewall rule.
                  </h3>
                  <p className="text-sm text-text-secondary leading-relaxed max-w-xl">
                    Every proposed action goes through an automated validation check, prompts an analyst before execution, records audit trails, and supports instant rollback.
                  </p>
                </div>
                <div className="shrink-0 flex items-center gap-3 px-4 py-3 rounded-2xl bg-prism-lime/18 border border-prism-lime/40 text-sm font-bold text-text-primary">
                  <RotateCcw className="w-5 h-5 text-emerald-signal" />
                  <span>1-Click Rollback Ready</span>
                </div>
              </div>
            </div>
          </div>
        </motion.section>

        {/* ── 11. RESEARCH & TECHNICAL FOUNDATIONS ─────────────────────────── */}
        <motion.section id="research" {...revealProps} className="py-16 sm:py-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="max-w-3xl space-y-2.5">
              <span className="text-xs font-bold uppercase tracking-wider text-violet-intelligence">
                11 — Verified Research Foundations
              </span>
              <h2 className="font-display text-2xl sm:text-4xl font-extrabold text-text-primary">
                Evaluated on 3.83 million real CICIoT2023 network flows.
              </h2>
              <p className="text-sm sm:text-base text-text-secondary">
                All figures below come strictly from verified training, validation, and runtime benchmarks recorded in KRONOS engineering reports—nothing inflated or estimated.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              <div className="rounded-[22px] prism-metric-violet text-white p-6 space-y-1.5 shadow-prism-violet">
                <p className="text-xs font-semibold opacity-90">CICIoT2023 Dataset Size</p>
                <p className="font-display text-3xl font-extrabold">3,839,370</p>
                <p className="text-xs opacity-85">Cleaned flow rows across 63 CSV shards (39 features)</p>
              </div>
              <div className="rounded-[22px] prism-metric-mint text-white p-6 space-y-1.5 shadow-prism-card">
                <p className="text-xs font-semibold opacity-95">Stage 1 Detection ROC-AUC</p>
                <p className="font-display text-3xl font-extrabold">0.9970</p>
                <p className="text-xs opacity-90">5-fold CV mean 0.9910 • CV Macro F1: 0.9049</p>
              </div>
              <div className="rounded-[22px] prism-metric-peach text-[#202031] p-6 space-y-1.5 shadow-prism-card">
                <p className="text-xs font-semibold opacity-90">Stage 2 Multiclass Scope</p>
                <p className="font-display text-3xl font-extrabold">33 Classes</p>
                <p className="text-xs opacity-85">CV Macro F1: 0.8370 • Weighted Test F1: 0.7782</p>
              </div>
              <div className="rounded-[22px] prism-metric-lime text-[#202031] p-6 space-y-1.5 shadow-prism-card">
                <p className="text-xs font-semibold opacity-90">Warm TreeSHAP Latency</p>
                <p className="font-display text-3xl font-extrabold">~341 ms</p>
                <p className="text-xs opacity-85">Verified benchmark attribution response time</p>
              </div>
            </div>
          </div>
        </motion.section>

        {/* ── 12. INTERACTIVE PLATFORM PREVIEW ─────────────────────────────── */}
        <motion.section {...revealProps} className="py-12 sm:py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="rounded-[28px] bg-canvas-primary border border-border-subtle shadow-prism-card p-6 sm:p-10 space-y-8">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-violet-intelligence">
                    12 — Interactive Platform Preview
                  </span>
                  <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-text-primary mt-1">
                    Explore the PRISM workspace before signing in
                  </h2>
                </div>

                <div
                  role="tablist"
                  aria-label="Platform workspace modes"
                  className="inline-flex flex-wrap gap-1.5 p-1.5 rounded-2xl bg-canvas-secondary border border-border-subtle"
                >
                  {PREVIEW_TABS.map((tab) => {
                    const selected = previewTab === tab.id
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        onClick={() => setPreviewTab(tab.id)}
                        className={cn(
                          'px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all',
                          selected
                            ? 'kronos-btn-primary text-white shadow-sm'
                            : 'text-text-secondary hover:text-text-primary'
                        )}
                      >
                        {tab.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                <div className="lg:col-span-5 space-y-4">
                  <h3 className="font-display text-2xl font-bold text-text-primary">
                    {activePreview.title}
                  </h3>
                  <p className="text-sm sm:text-base text-text-secondary leading-relaxed">
                    {activePreview.description}
                  </p>
                  <ul className="space-y-2.5 pt-2">
                    {activePreview.bullets.map((b) => (
                      <li key={b} className="flex items-start gap-2.5 text-sm text-text-primary">
                        <CheckCircle2 className="w-4 h-4 text-emerald-signal shrink-0 mt-0.5" />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Stylized PRISM Dashboard Frame Preview */}
                <div className="lg:col-span-7 rounded-[24px] bg-canvas-secondary border border-border-subtle p-4 sm:p-5">
                  <div className="rounded-[18px] overflow-hidden border border-border-subtle bg-canvas-primary grid grid-cols-12 min-h-[240px]">
                    <div className="col-span-4 sm:col-span-3 bg-[#191923] p-4 space-y-2.5 text-[#A1A0B8]">
                      <div className="text-xs font-bold text-white mb-4">KRONOS PRISM</div>
                      <div
                        className={cn(
                          'px-2.5 py-1.5 rounded-lg text-[11px] font-semibold',
                          previewTab === 'overview'
                            ? 'bg-[#7038F5] text-white'
                            : 'text-[#A1A0B8]'
                        )}
                      >
                        Overview
                      </div>
                      <div
                        className={cn(
                          'px-2.5 py-1.5 rounded-lg text-[11px] font-semibold',
                          previewTab === 'explain'
                            ? 'bg-[#7038F5] text-white'
                            : 'text-[#A1A0B8]'
                        )}
                      >
                        Threats &amp; SHAP
                      </div>
                      <div
                        className={cn(
                          'px-2.5 py-1.5 rounded-lg text-[11px] font-semibold',
                          previewTab === 'cameralab'
                            ? 'bg-[#7038F5] text-white'
                            : 'text-[#A1A0B8]'
                        )}
                      >
                        Camera Lab
                      </div>
                    </div>

                    <div className="col-span-8 sm:col-span-9 p-5 space-y-4">
                      {previewTab === 'overview' && (
                        <>
                          <div className="grid grid-cols-3 gap-2.5">
                            <div className="h-14 rounded-xl prism-metric-violet p-2.5 text-white text-[11px] font-bold">
                              Devices
                            </div>
                            <div className="h-14 rounded-xl prism-metric-mint p-2.5 text-white text-[11px] font-bold">
                              Activity
                            </div>
                            <div className="h-14 rounded-xl prism-metric-peach p-2.5 text-[#202031] text-[11px] font-bold">
                              Alerts
                            </div>
                          </div>
                          <div className="h-28 rounded-xl bg-canvas-secondary border border-border-subtle p-3 flex items-end gap-2.5">
                            {[45, 78, 52, 90, 62, 70].map((h, i) => (
                              <div
                                key={i}
                                className="flex-1 rounded-t-lg"
                                style={{
                                  height: `${h}%`,
                                  background:
                                    i % 2 === 0
                                      ? 'linear-gradient(180deg, #7038F5, #8657FF)'
                                      : 'linear-gradient(180deg, #50B5A4, #43AFE4)',
                                }}
                              />
                            ))}
                          </div>
                        </>
                      )}

                      {previewTab === 'explain' && (
                        <div className="space-y-3">
                          <div className="flex items-center gap-2 text-xs font-bold text-text-primary">
                            <ShieldAlert className="w-4 h-4 text-crimson-threat" />
                            <span>Plain-English Root Cause</span>
                          </div>
                          <p className="text-xs text-text-secondary leading-relaxed">
                            “Rapid half-open TCP requests arrived faster than normal baseline communication. TreeSHAP highlights packet rate and SYN count as primary risk indicators.”
                          </p>
                          <div className="grid grid-cols-2 gap-2 text-[11px]">
                            <div className="p-2.5 rounded-xl bg-canvas-secondary font-semibold text-violet-intelligence">
                              RAG + Evidence Agents
                            </div>
                            <div className="p-2.5 rounded-xl bg-canvas-secondary font-semibold text-emerald-signal">
                              Validation Approved
                            </div>
                          </div>
                        </div>
                      )}

                      {previewTab === 'cameralab' && (
                        <div className="space-y-3">
                          <div className="flex items-center justify-between text-xs font-bold text-text-primary">
                            <span>iot-cam-01 • Loopback Sandbox</span>
                            <span className="px-2 py-0.5 rounded-full bg-prism-mint/16 text-emerald-signal">
                              Ready
                            </span>
                          </div>
                          <div className="rounded-xl bg-[#191923] text-[#D6D4EC] p-3 font-mono text-[11px] space-y-1">
                            <div>$ kronos-lab camera start</div>
                            <div className="text-[#50B5A4]">[CAMERA] Virtual IP Camera bound to 127.0.0.1:18101</div>
                            <div>$ kronos-lab replay ddos</div>
                            <div className="text-[#FFA477]">[ML] Stage1=Attack -&gt; Incident recorded cleanly</div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </motion.section>

        {/* ── 13. FINAL CALL TO ACTION ─────────────────────────────────────── */}
        <motion.section {...revealProps} className="py-12 sm:py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="rounded-[30px] prism-banner-violet p-8 sm:p-14 text-white grid grid-cols-1 lg:grid-cols-12 gap-8 items-center shadow-prism-violet">
              <div className="lg:col-span-8 space-y-4">
                <h2 className="font-display text-3xl sm:text-4xl font-extrabold leading-tight">
                  Protect smart infrastructure with intelligence you can actually verify.
                </h2>
                <p className="text-sm sm:text-base text-white/90 max-w-2xl leading-relaxed">
                  Create your account or launch the KRONOS PRISM console to inspect real network telemetry, explore explanations, and test response controls safely.
                </p>
                <div className="flex flex-wrap gap-3.5 pt-2">
                  <Button
                    size="lg"
                    variant="secondary"
                    onClick={() => navigate('/register')}
                    className="!bg-white !text-[#202031] hover:!bg-white/90"
                    rightIcon={<ArrowRight className="w-4 h-4" />}
                  >
                    Create Account
                  </Button>
                  <Link
                    to="/login"
                    className="inline-flex items-center justify-center px-6 py-3 rounded-2xl text-sm sm:text-base font-bold border border-white/40 text-white hover:bg-white/12 transition-colors"
                  >
                    Sign In to Console
                  </Link>
                </div>
              </div>
              <div className="hidden lg:flex lg:col-span-4 justify-center">
                <PrismIntelligenceOrb size={180} />
              </div>
            </div>
          </div>
        </motion.section>
      </main>

      {/* ── 14. PROFESSIONAL FOOTER ────────────────────────────────────────── */}
      <PublicFooter />
    </div>
  )
}
