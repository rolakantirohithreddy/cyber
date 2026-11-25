import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  GraduationCap,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  ShieldCheck,
  Cpu,
  Layers,
  Sparkles,
  Bot,
  Zap,
  FlaskConical,
  Award,
  CheckCircle2,
  BookOpen,
  HelpCircle,
} from 'lucide-react'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { cn } from '@/utils/cn'

interface PresentationStage {
  id: number
  title: string
  subtitle: string
  icon: any
  demoRoute: string
  demoLabel: string
  keyPoints: string[]
  defenseQnA: { question: string; answer: string }
}

const PRESENTATION_STAGES: PresentationStage[] = [
  {
    id: 1,
    title: 'Project Vision & Architecture',
    subtitle: 'Multi-Agent Explainable Cybersecurity Incident Response Assistant for IoT Networks',
    icon: ShieldCheck,
    demoRoute: '/dashboard',
    demoLabel: 'View Command Center',
    keyPoints: [
      'Addresses IoT vulnerabilities: resource constraints, unpatched firmware, and lack of host agents.',
      'Operates like an intelligent miniature Security Operations Center (SOC), not merely a passive prediction dashboard.',
      'Unified architecture combining live packet capture, 39-feature extraction, ML classification, and autonomous agents.',
      '100% operational offline without external internet or mandatory API keys.',
    ],
    defenseQnA: {
      question: 'What distinguishes KRONOS from typical ML intrusion detection projects?',
      answer:
        'Most academic systems stop at displaying an attack classification accuracy metric. KRONOS completes the incident response lifecycle: it attributes predictions with TreeSHAP, retrieves MITRE knowledge, calculates calibrated risk, synthesizes firewall commands, validates against gateway blacklisting, and dispatches containment.',
    },
  },
  {
    id: 2,
    title: 'Zero-Touch Discovery & Trust Pinning',
    subtitle: 'Multi-signal heuristic device identification and state tracking',
    icon: Layers,
    demoRoute: '/topology',
    demoLabel: 'Explore Network Topology',
    keyPoints: [
      'Continuous ARP and ICMP probing discovers IoT nodes dynamically without requiring agent software on devices.',
      'OUI vendor resolution and multi-signal heuristics categorize nodes into Cameras, Plugs, Sensors, or Gateways.',
      'Trust Pinning mechanism locks confirmed MAC-IP pairs into the SQLite registry to prevent spoofing.',
      'Interactive radial SVG topology visualization displays gateway hierarchy and real-time node states.',
    ],
    defenseQnA: {
      question: 'How does KRONOS handle dynamic IP changes via DHCP?',
      answer:
        'The discovery engine cross-references MAC addresses with IP leases. When a device is pinned in the registry, its hardware identity is locked; if its IP changes, the sniffer automatically adapts its packet filter.',
    },
  },
  {
    id: 3,
    title: 'Two-Stage XGBoost ML Engine',
    subtitle: 'Sequential gradient boosting ensemble trained on 39 network flow features',
    icon: Cpu,
    demoRoute: '/model',
    demoLabel: 'Inspect Model Architecture',
    keyPoints: [
      'Stage 1 (Binary Gate): High-speed filtering separates normal benign traffic from anomalous packets in < 4.2ms.',
      'Stage 2 (Multiclass Attribution): Categorizes attacks into DDoS-SYN, DDoS-UDP, PortScan, Mirai, or BruteForce.',
      '39 statistical bidirectional features extracted over sliding time windows (durations, rates, IAT, packet sizes, flags).',
      'High accuracy (99.4%+) with low false positive rates, optimized for Windows 16 GB RAM and RTX 3050 GPU.',
    ],
    defenseQnA: {
      question: 'Why choose XGBoost instead of a Deep Learning model (e.g. LSTM or Transformer)?',
      answer:
        'XGBoost demonstrates state-of-the-art performance on tabular network flow telemetry. More importantly, tree-based models enable exact polynomial-time SHAP feature attributions via TreeSHAP, whereas deep learning explainability (Integrated Gradients) is computationally prohibitive in real-time SOC environments.',
    },
  },
  {
    id: 4,
    title: 'Explainable AI via TreeSHAP',
    subtitle: 'Transparent feature attribution eliminating the "black-box" dilemma',
    icon: Sparkles,
    demoRoute: '/incidents',
    demoLabel: 'View Threat Investigation',
    keyPoints: [
      'Calculates exact Shapley values showing which specific network telemetry features drove the attack classification.',
      'Diverging visualization: Crimson bars push toward Attack; Emerald bars push toward Benign baseline.',
      'Reveals operational anomalies (e.g. flow_pkts_s exceeding 1,200 pps, or elevated syn_flag_cnt).',
      'Provides human analysts with actionable technical evidence for incident triage.',
    ],
    defenseQnA: {
      question: 'How do you prevent the AI explanations from hallucinating?',
      answer:
        'TreeSHAP is deterministic mathematical attribution computed directly from the decision trees of the trained XGBoost model. It does not use generative LLMs to "guess" why the model made a prediction.',
    },
  },
  {
    id: 5,
    title: 'Multi-Agent Orchestration Pipeline',
    subtitle: 'Six specialized agents collaborating on incident resolution',
    icon: Bot,
    demoRoute: '/agents',
    demoLabel: 'View Agent Pipeline',
    keyPoints: [
      'Evidence Agent: Normalizes 39 features and flags statistical anomalies.',
      'RAG Agent: Queries local air-gapped vector store for MITRE ATT&CK and NIST SP 800-61 playbooks.',
      'Risk Agent: Quantifies asset criticality and generates calibrated risk ratings (Critical, High, Medium, Low).',
      'Mitigation Agent: Formulates precise Windows Firewall (netsh) commands.',
      'Validation Agent: Safety gatekeeper preventing service disruption.',
      'Report Agent: Synthesizes technical dossiers and executive PDF reports.',
    ],
    defenseQnA: {
      question: 'Can the multi-agent pipeline function without internet access or Gemini API keys?',
      answer:
        'Yes, completely. KRONOS has an internal deterministic fallback coordinator that synthesizes grounded mitigation and risk assessments locally without external cloud calls. Gemini is an optional accelerator.',
    },
  },
  {
    id: 6,
    title: 'Safety Guardrails & Human-in-the-Loop',
    subtitle: 'Guaranteed non-disruptive response and reversible isolation',
    icon: Zap,
    demoRoute: '/response',
    demoLabel: 'Open Response Center',
    keyPoints: [
      'Human-in-the-Loop: Mitigations require explicit analyst authorization before execution.',
      'Validation Agent Hard Rules: Absolute refusal to blacklist Default Gateway (192.168.1.1) or DNS servers.',
      'Reversibility: Every firewall containment rule can be rolled back with a single click.',
      'Idempotent netsh commands avoid duplicate or conflicting firewall entries.',
    ],
    defenseQnA: {
      question: 'What happens if the model falsely predicts the gateway is attacking?',
      answer:
        'The Validation Agent intercepts the mitigation request before execution. If the target IP matches the default gateway, loopback, or DNS server, the action is automatically rejected with an audit log warning.',
    },
  },
  {
    id: 7,
    title: 'Hardware-Free Evaluation Laboratory',
    subtitle: 'Live simulation testbed for academic demonstration & validation',
    icon: FlaskConical,
    demoRoute: '/laboratory',
    demoLabel: 'Launch Virtual Lab',
    keyPoints: [
      'Virtual IoT Nodes: RTSP IP Camera, Smart Relay Plug, and Environmental Sensor.',
      'Socket-level simulation generates authentic network traffic on Windows loopback.',
      'Attack Injection panel allows on-demand triggering of SYN floods, UDP storms, and PortScans.',
      'Offline PCAP Analyzer and Dataset Replay benchmark model metrics against ground-truth data.',
    ],
    defenseQnA: {
      question: 'How do you prove the system works if IoT hardware is unavailable?',
      answer:
        'The Virtual Laboratory spawns real background sockets emitting standard protocol streams (RTSP, MQTT, CoAP). Attack injections generate genuine packets that pass through the Npcap sniffer, feature extractor, and XGBoost pipeline exactly like physical hardware.',
    },
  },
]

export const MentorPresentationPage: React.FC = () => {
  const navigate = useNavigate()
  const [currentStageIndex, setCurrentStageIndex] = useState(0)

  const stage = PRESENTATION_STAGES[currentStageIndex]
  const IconComponent = stage.icon

  const handleNext = () => {
    if (currentStageIndex < PRESENTATION_STAGES.length - 1) {
      setCurrentStageIndex(currentStageIndex + 1)
    }
  }

  const handlePrev = () => {
    if (currentStageIndex > 0) {
      setCurrentStageIndex(currentStageIndex - 1)
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs uppercase tracking-widest text-violet-intelligence">
              Developer Tools · Walkthrough
            </span>
            <span className="text-text-muted">/</span>
            <span className="text-xs text-text-secondary">Research Demonstration</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-text-primary font-display flex items-center gap-3">
            <GraduationCap className="w-6 h-6 text-violet-intelligence" />
            Project Review &amp; Architecture Walkthrough
          </h1>
          <p className="text-sm text-text-secondary mt-1">
            Structured 7-stage walkthrough with deep links and architecture answers
          </p>
        </div>

        {/* Stage Navigation Indicator */}
        <div className="flex items-center gap-2 font-mono text-xs">
          <Button
            variant="outline"
            size="sm"
            onClick={handlePrev}
            disabled={currentStageIndex === 0}
            icon={<ChevronLeft className="w-4 h-4" />}
          >
            Previous
          </Button>
          <span className="px-3 py-1 bg-canvas-secondary border border-border-subtle rounded text-text-primary">
            Stage {stage.id} of {PRESENTATION_STAGES.length}
          </span>
          <Button
            variant="primary"
            size="sm"
            onClick={handleNext}
            disabled={currentStageIndex === PRESENTATION_STAGES.length - 1}
            icon={<ChevronRight className="w-4 h-4" />}
          >
            Next Stage
          </Button>
        </div>
      </div>

      {/* Stage Selector Pills */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
        {PRESENTATION_STAGES.map((s, idx) => {
          const isActive = idx === currentStageIndex
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setCurrentStageIndex(idx)}
              className={cn(
                'p-2.5 rounded-xl border text-left transition-all font-mono text-xs flex flex-col justify-between h-20',
                isActive
                  ? 'bg-violet-intelligence/12 border-violet-intelligence text-violet-intelligence shadow-violet-glow'
                  : 'bg-canvas-primary border-border-subtle text-text-secondary hover:border-border-strong'
              )}
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase font-bold text-text-muted">
                  0{s.id}
                </span>
                {isActive && <span className="w-1.5 h-1.5 rounded-full bg-violet-intelligence" />}
              </div>
              <span className="font-sans font-semibold text-[11px] text-text-primary line-clamp-2">
                {s.title}
              </span>
            </button>
          )
        })}
      </div>

      {/* Main Slide Card */}
      <Card className="p-8 border-l-4 border-l-violet-intelligence space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 border-b border-border-subtle pb-5">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-violet-intelligence/12 border border-violet-intelligence/30 flex items-center justify-center shrink-0">
              <IconComponent className="w-6 h-6 text-violet-intelligence" />
            </div>
            <div>
              <div className="font-mono text-xs text-violet-intelligence uppercase tracking-widest font-bold">
                STAGE 0{stage.id}
              </div>
              <h2 className="text-2xl font-bold text-text-primary font-display mt-0.5">
                {stage.title}
              </h2>
              <p className="text-sm text-text-secondary mt-1">{stage.subtitle}</p>
            </div>
          </div>

          <Button
            variant="primary"
            onClick={() => navigate(stage.demoRoute)}
            icon={<ExternalLink className="w-4 h-4" />}
          >
            {stage.demoLabel}
          </Button>
        </div>

        <div className="space-y-3">
          <h3 className="font-mono text-xs uppercase tracking-wider text-text-muted font-semibold">
            Key Architectural Highlights
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {stage.keyPoints.map((point, i) => (
              <div
                key={i}
                className="p-4 rounded-xl bg-canvas-secondary border border-border-subtle flex items-start gap-3"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-signal shrink-0 mt-0.5" />
                <span className="text-xs text-text-secondary leading-relaxed font-sans">{point}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="p-5 rounded-xl aurora-gradient border border-violet-intelligence/30 space-y-2">
          <div className="flex items-center gap-2 text-violet-intelligence font-mono text-xs font-bold uppercase tracking-wider">
            <HelpCircle className="w-4 h-4" />
            <span>Technical Design Explanation</span>
          </div>
          <div className="text-sm font-semibold text-text-primary font-display pt-1">
            Q: {stage.defenseQnA.question}
          </div>
          <div className="text-xs text-text-secondary font-sans leading-relaxed pt-1 border-t border-border-subtle">
            <strong>A:</strong> {stage.defenseQnA.answer}
          </div>
        </div>
      </Card>
    </div>
  )
}
export default MentorPresentationPage