import React, { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Activity,
  AlertTriangle,
  Bot,
  Layers,
  RefreshCw,
  Sparkles,
} from 'lucide-react'
import { getSystemReadinessApi } from '@/services/api/system'
import { listIncidentsApi, getIncidentTracesApi } from '@/services/api/incidents'
import type { AgentExecutionTrace } from '@/services/api/types'
import { Card } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { cn } from '@/utils/cn'

interface AgentMeta {
  id: string
  name: string
  role: string
  purpose: string
  modelType: string
  defaultLatency: string
  safetyConstraint: string
  color: string
}

const AGENTS_LIST: AgentMeta[] = [
  {
    id: 'evidence',
    name: 'Evidence Agent',
    role: 'Feature Attribution & Deviation Analysis',
    purpose:
      'Formats the 39 CICIoT2023 flow features and TreeSHAP z-score deviations into human-auditable technical statements.',
    modelType: 'Deterministic SHAP/Z-Score Synthesizer',
    defaultLatency: '< 4ms',
    safetyConstraint: 'Grounded purely in extracted flow vector',
    color: 'border-l-cyan-electric text-cyan-electric',
  },
  {
    id: 'rag',
    name: 'RAG Agent',
    role: 'Tactical Threat Knowledge Retrieval',
    purpose:
      'Matches detected attack classes against the MITRE ATT&CK, NIST SP 800, and CISA cybersecurity knowledge base.',
    modelType: 'Offline Knowledge Base Matcher',
    defaultLatency: '< 5ms',
    safetyConstraint: 'Deterministic local KB citations',
    color: 'border-l-violet-intelligence text-violet-intelligence',
  },
  {
    id: 'risk',
    name: 'Risk Agent',
    role: 'Quantitative Risk Assessment',
    purpose:
      'Combines two-stage XGBoost probabilities, asset criticality, packet rate, and recurrence count into calibrated 0–100 severity.',
    modelType: 'Calibrated Multi-Factor Scoring',
    defaultLatency: '< 2ms',
    safetyConstraint: 'Bounded 0–100 scoring guarantees',
    color: 'border-l-amber-warning text-amber-warning',
  },
  {
    id: 'mitigation',
    name: 'Mitigation Agent',
    role: 'Response Synthesis & Firewall Rules',
    purpose:
      'Synthesizes targeted containment plans and reversible host firewall isolation commands per attack class.',
    modelType: 'Policy-Grounded Rule Synthesizer',
    defaultLatency: '< 8ms',
    safetyConstraint: 'Reversible rules with rollback target tracking',
    color: 'border-l-crimson-threat text-crimson-threat',
  },
  {
    id: 'validation',
    name: 'Validation Agent',
    role: 'Safety Verification & Guardrails',
    purpose:
      'Guarantees default gateway IP, loopback, DNS infrastructure, and broadcast endpoints cannot be auto-isolated.',
    modelType: 'Deterministic Criticality Gate',
    defaultLatency: '< 1ms',
    safetyConstraint: 'Absolute refusal to isolate gateway/loopback/DNS',
    color: 'border-l-emerald-signal text-emerald-signal',
  },
  {
    id: 'report',
    name: 'Report Agent',
    role: 'Executive & Technical Dossier Synthesis',
    purpose:
      'Consolidates ML outputs, SHAP evidence, risk score, RAG context, and mitigation plan into structured PDF-ready records.',
    modelType: 'Structured Dossier Assembler',
    defaultLatency: '< 15ms',
    safetyConstraint: 'Consistent provenance across all 6 stages',
    color: 'border-l-cyan-electric text-cyan-electric',
  },
]

function safeFormatTime(value?: string | null): string {
  if (!value) return 'N/A'
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleString()
}

export const AgentIntelligencePage: React.FC = () => {
  const [selectedAgent, setSelectedAgent] = useState<AgentMeta | null>(null)
  const [selectedTrace, setSelectedTrace] = useState<AgentExecutionTrace | null>(null)
  const [selectedIncidentId, setSelectedIncidentId] = useState<number | null>(null)
  const [filterAgent, setFilterAgent] = useState<string>('all')

  const { data: readiness } = useQuery({
    queryKey: ['system-readiness'],
    queryFn: getSystemReadinessApi,
  })

  const {
    data: incidents = [],
    isLoading: isLoadingIncidents,
    isError: isIncidentsError,
    refetch: refetchIncidents,
  } = useQuery({
    queryKey: ['incidents', 'agents-view'],
    queryFn: () => listIncidentsApi({ limit: 30 }),
  })

  useEffect(() => {
    if (!selectedIncidentId && incidents.length > 0) {
      setSelectedIncidentId(incidents[0].id)
    }
  }, [incidents, selectedIncidentId])

  const activeIncidentId = selectedIncidentId ?? incidents[0]?.id ?? null

  const {
    data: traces = [],
    isLoading: isLoadingTraces,
    isError: isTracesError,
    error: tracesError,
    refetch: refetchTraces,
  } = useQuery({
    queryKey: ['incident-traces', activeIncidentId],
    queryFn: () => (activeIncidentId ? getIncidentTracesApi(activeIncidentId) : Promise.resolve([])),
    enabled: !!activeIncidentId,
  })

  const llm = readiness?.llm_provider as
    | { provider?: string; model?: string; status?: string; api_key_configured?: boolean; last_error?: string }
    | undefined
  const llmIsGemini = llm?.provider === 'google_gemini' && llm?.status === 'configured' && !llm?.last_error

  const filteredTraces = traces.filter((t) => {
    if (filterAgent === 'all') return true
    return (t.agent_name || '').toLowerCase().includes(filterAgent.toLowerCase())
  })

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs uppercase tracking-widest text-cyan-electric">
              Intelligence
            </span>
            <span className="text-text-muted">/</span>
            <span className="text-xs text-text-secondary">Multi-Agent Architecture</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-text-primary font-display flex items-center gap-3">
            <Bot className="w-6 h-6 text-violet-intelligence" />
            Multi-Agent Orchestration & Execution Traces
          </h1>
          <p className="text-sm text-text-secondary mt-1">
            Six specialized autonomous agents coordinating explainable cybersecurity incident response
          </p>
        </div>

        <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-canvas-secondary border border-border-subtle text-xs font-mono">
          <Sparkles className="w-3.5 h-3.5 text-violet-intelligence" />
          <span className="text-text-muted">Orchestrator LLM:</span>
          {llmIsGemini ? (
            <span className="text-cyan-electric font-semibold">
              Gemini ({llm?.model || 'configured'})
            </span>
          ) : (
            <span className="text-emerald-signal font-semibold">
              Offline Deterministic Pipeline
            </span>
          )}
        </div>
      </div>

      {/* Pipeline Flow Visualization */}
      <Card className="p-6 overflow-hidden">
        <div className="flex items-center justify-between mb-4 border-b border-border-subtle pb-3">
          <div>
            <h2 className="text-sm font-semibold text-text-primary flex items-center gap-2">
              <Layers className="w-4 h-4 text-cyan-electric" />
              Coordinated Multi-Agent Incident Response Pipeline
            </h2>
            <p className="text-xs text-text-secondary mt-0.5">
              Dependency-ordered execution with concurrent evidence & knowledge stages and safety guardrails
            </p>
          </div>
          <span className="font-mono text-xs text-text-muted">6 Pipeline Stages</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {AGENTS_LIST.map((agent, index) => (
            <div
              key={agent.id}
              onClick={() => setSelectedAgent(agent)}
              className={cn(
                'p-4 rounded-lg bg-canvas-secondary/70 border border-border-subtle hover:border-cyan-electric/50 transition-all cursor-pointer border-l-4 space-y-3 group',
                agent.color
              )}
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] text-text-muted uppercase tracking-widest">
                  STAGE 0{index + 1}
                </span>
                <span className="font-mono text-xs text-text-secondary">{agent.defaultLatency}</span>
              </div>

              <div>
                <h3 className="font-semibold text-text-primary text-sm group-hover:text-cyan-electric transition-colors">
                  {agent.name}
                </h3>
                <p className="text-xs text-cyan-electric font-mono mt-0.5">{agent.role}</p>
              </div>

              <p className="text-xs text-text-secondary leading-relaxed">{agent.purpose}</p>

              <div className="pt-2 border-t border-border-subtle flex items-center justify-between text-[11px] text-text-muted font-mono">
                <span>Guardrail:</span>
                <span className="text-text-primary truncate max-w-[180px]" title={agent.safetyConstraint}>
                  {agent.safetyConstraint}
                </span>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Execution Traces Stream */}
      <Card className="p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 mb-4 border-b border-border-subtle pb-3">
          <div>
            <h2 className="text-sm font-semibold text-text-primary flex items-center gap-2">
              <Activity className="w-4 h-4 text-violet-intelligence" />
              Agent Execution Traces
            </h2>
            <p className="text-xs text-text-secondary mt-0.5">
              Measured agent timings, input contexts, synthesized outputs, and fallback telemetry per incident
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {incidents.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="text-xs text-text-muted font-mono">Incident:</span>
                <select
                  value={activeIncidentId ?? ''}
                  onChange={(e) => setSelectedIncidentId(Number(e.target.value))}
                  aria-label="Select Incident Traces"
                  className="bg-canvas-secondary border border-border-subtle rounded-lg text-xs px-2.5 py-1.5 text-text-primary focus:outline-none focus:border-cyan-electric font-mono max-w-[260px]"
                >
                  {incidents.map((inc) => (
                    <option key={inc.id} value={inc.id}>
                      #{inc.id} — {inc.attack_type} ({inc.risk_label})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex items-center gap-2">
              <span className="text-xs text-text-muted font-mono">Agent:</span>
              <select
                value={filterAgent}
                onChange={(e) => setFilterAgent(e.target.value)}
                aria-label="Filter Agent Traces"
                className="bg-canvas-secondary border border-border-subtle rounded-lg text-xs px-2.5 py-1.5 text-text-primary focus:outline-none focus:border-cyan-electric font-mono"
              >
                <option value="all">All Agents</option>
                <option value="evidence">Evidence Agent</option>
                <option value="rag">RAG Agent</option>
                <option value="risk">Risk Agent</option>
                <option value="mitigation">Mitigation Agent</option>
                <option value="validation">Validation Agent</option>
                <option value="report">Report Agent</option>
              </select>
            </div>

            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                refetchIncidents()
                refetchTraces()
              }}
              className="gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </Button>
          </div>
        </div>

        {(isIncidentsError || isTracesError) && (
          <div className="mb-4 p-4 rounded-lg bg-crimson-threat/10 border border-crimson-threat/30 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 text-xs text-crimson-threat">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{(tracesError as Error)?.message || 'Failed to load execution traces.'}</span>
            </div>
            <Button size="sm" variant="secondary" onClick={() => refetchTraces()}>
              Retry
            </Button>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-mono">
            <thead className="bg-canvas-secondary text-text-muted border-b border-border-subtle">
              <tr>
                <th className="py-2.5 px-3">Agent</th>
                <th className="py-2.5 px-3">Run Ref / Incident</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Latency</th>
                <th className="py-2.5 px-3">Execution Summary</th>
                <th className="py-2.5 px-3 text-right">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle/70 font-sans">
              {isLoadingIncidents || isLoadingTraces ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-text-muted font-mono">
                    Loading agent execution telemetry...
                  </td>
                </tr>
              ) : filteredTraces.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-text-muted font-mono">
                    {activeIncidentId
                      ? 'No recorded execution traces for this incident / filter.'
                      : 'No incidents recorded yet. Trigger detection in Live Monitoring, PCAP Analyzer, or Virtual IoT Lab.'}
                  </td>
                </tr>
              ) : (
                filteredTraces.map((trace, idx) => {
                  const statusNorm = (trace.status || 'completed').toLowerCase()
                  const badgeVariant =
                    statusNorm === 'success' || statusNorm === 'completed'
                      ? 'success'
                      : statusNorm === 'fallback' || statusNorm === 'skipped'
                      ? 'warning'
                      : 'danger'
                  const runShort = trace.run_id ? String(trace.run_id).slice(0, 8) : null
                  return (
                    <tr
                      key={trace.id ?? idx}
                      className="hover:bg-canvas-elevated/60 transition-colors group cursor-pointer"
                      onClick={() => setSelectedTrace(trace)}
                    >
                      <td className="py-3 px-3 font-mono font-semibold text-text-primary flex items-center gap-2">
                        <Bot className="w-3.5 h-3.5 text-violet-intelligence shrink-0" />
                        <span>{trace.agent_name || 'unknown'}</span>
                      </td>

                      <td className="py-3 px-3 font-mono text-text-secondary text-[11px]">
                        {trace.incident_id ? `#${trace.incident_id}` : ''}
                        {trace.incident_id && runShort ? ' · ' : ''}
                        {runShort || (!trace.incident_id ? 'N/A' : '')}
                      </td>

                      <td className="py-3 px-3">
                        <Badge variant={badgeVariant} className="text-[10px] uppercase font-mono">
                          {trace.status || 'completed'}
                        </Badge>
                      </td>

                      <td className="py-3 px-3 font-mono text-cyan-electric font-semibold">
                        {Number(trace.latency_ms ?? 0).toFixed(2)}ms
                      </td>

                      <td className="py-3 px-3 text-text-secondary text-xs max-w-[340px] truncate">
                        {trace.output_summary || trace.error_message || 'Execution finished without summary payload.'}
                      </td>

                      <td className="py-3 px-3 text-right">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={(e) => {
                            e.stopPropagation()
                            setSelectedTrace(trace)
                          }}
                        >
                          Inspect
                        </Button>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Trace Inspector Modal */}
      <Modal
        isOpen={!!selectedTrace}
        onClose={() => setSelectedTrace(null)}
        title={`Execution Trace — ${selectedTrace?.agent_name || 'Agent'}`}
        description={`Run Reference: ${selectedTrace?.run_id || 'Recorded Incident Run'}`}
      >
        {selectedTrace && (
          <div className="space-y-4 text-xs font-mono">
            <div className="grid grid-cols-2 gap-3 p-3 bg-canvas-secondary rounded-lg border border-border-subtle">
              <div>
                <span className="text-text-muted">Status:</span>
                <span className="ml-2 font-bold uppercase text-emerald-signal">
                  {selectedTrace.status}
                </span>
              </div>
              <div>
                <span className="text-text-muted">Execution Latency:</span>
                <span className="ml-2 font-bold text-cyan-electric">
                  {Number(selectedTrace.latency_ms ?? 0).toFixed(2)} ms
                </span>
              </div>
              <div>
                <span className="text-text-muted">Incident Reference:</span>
                <span className="ml-2 text-text-primary">
                  {selectedTrace.incident_id ? `#${selectedTrace.incident_id}` : activeIncidentId ? `#${activeIncidentId}` : 'Standalone'}
                </span>
              </div>
              <div>
                <span className="text-text-muted">Recorded At:</span>
                <span className="ml-2 text-text-primary">
                  {safeFormatTime(selectedTrace.created_at || (selectedTrace as any).timestamp)}
                </span>
              </div>
            </div>

            {selectedTrace.input_summary && (
              <div>
                <label className="text-text-muted uppercase text-[10px] tracking-wider block mb-1">
                  Input Telemetry / Context
                </label>
                <div className="p-3 rounded bg-canvas-primary border border-border-subtle text-text-secondary max-h-40 overflow-y-auto whitespace-pre-wrap font-sans text-xs">
                  {selectedTrace.input_summary}
                </div>
              </div>
            )}

            {selectedTrace.output_summary && (
              <div>
                <label className="text-text-muted uppercase text-[10px] tracking-wider block mb-1">
                  Synthesized Output / Action
                </label>
                <div className="p-3 rounded bg-canvas-primary border border-border-subtle text-emerald-signal max-h-40 overflow-y-auto whitespace-pre-wrap font-mono text-xs">
                  {selectedTrace.output_summary}
                </div>
              </div>
            )}

            {selectedTrace.error_message && (
              <div>
                <label className="text-crimson-threat uppercase text-[10px] tracking-wider block mb-1">
                  Error Detail
                </label>
                <div className="p-3 rounded bg-crimson-threat/10 border border-crimson-threat/30 text-crimson-threat font-mono text-xs">
                  {selectedTrace.error_message}
                </div>
              </div>
            )}

            <div className="flex justify-end pt-3 border-t border-border-subtle">
              <Button variant="secondary" onClick={() => setSelectedTrace(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Agent Detail Modal */}
      <Modal
        isOpen={!!selectedAgent}
        onClose={() => setSelectedAgent(null)}
        title={selectedAgent?.name || ''}
        description={selectedAgent?.role || ''}
      >
        {selectedAgent && (
          <div className="space-y-4 text-xs font-mono">
            <div>
              <span className="text-text-muted uppercase text-[10px] tracking-wider block mb-1">
                Mission & Behavioral Scope
              </span>
              <p className="text-text-primary font-sans text-sm leading-relaxed">
                {selectedAgent.purpose}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 p-3 bg-canvas-secondary rounded-lg border border-border-subtle">
              <div>
                <span className="text-text-muted">Engine Type:</span>
                <div className="text-cyan-electric font-semibold mt-0.5">
                  {selectedAgent.modelType}
                </div>
              </div>
              <div>
                <span className="text-text-muted">Target Latency:</span>
                <div className="text-text-primary font-semibold mt-0.5">
                  {selectedAgent.defaultLatency}
                </div>
              </div>
            </div>

            <div>
              <span className="text-text-muted uppercase text-[10px] tracking-wider block mb-1">
                Mandatory Operational Guardrail
              </span>
              <div className="p-3 rounded bg-emerald-signal/10 border border-emerald-signal/30 text-emerald-signal">
                {selectedAgent.safetyConstraint}
              </div>
            </div>

            <div className="flex justify-end pt-3 border-t border-border-subtle">
              <Button variant="secondary" onClick={() => setSelectedAgent(null)}>
                Dismiss
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
export default AgentIntelligencePage
