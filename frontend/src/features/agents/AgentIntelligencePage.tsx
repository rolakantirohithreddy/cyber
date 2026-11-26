import React, { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { BrainCircuit, GitBranch, ArrowRight, CheckCircle2, Clock } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { getIncidentTracesApi, listIncidentsApi } from '@/services/api/incidents'
import { getAgentStatusStyle } from '@/utils/statusTheme'
import { formatRelativeTime } from '@/utils/formatters'
import { cn } from '@/utils/cn'

const WORKFLOW_STAGES = [
  {
    phase: 'Parallel Phase 1',
    agents: [
      {
        key: 'rag',
        title: 'RAG Threat Retrieval',
        accent: '#7038F5',
        description: 'Fetches verified MITRE ATT&CK, NIST SP 800-82, and CISA guidance matching the predicted threat class.',
      },
      {
        key: 'evidence',
        title: 'SHAP Evidence Agent',
        accent: '#50B5A4',
        description: 'Translates numerical TreeSHAP attributions and baseline sigma deviations into plain-English insights.',
      },
    ],
  },
  {
    phase: 'Sequential Phase 2',
    agents: [
      {
        key: 'risk',
        title: 'Risk & Priority Scorer',
        accent: '#FFA477',
        description: 'Calculates Low / Medium / High / Critical risk severity factoring Stage 1 & Stage 2 certainty.',
      },
      {
        key: 'mitigation',
        title: 'Mitigation Planner',
        accent: '#43AFE4',
        description: 'Builds reversible device-appropriate response recommendations for analyst approval.',
      },
    ],
  },
  {
    phase: 'Sequential Phase 3',
    agents: [
      {
        key: 'validation',
        title: 'Safety Validation Guard',
        accent: '#94CD54',
        description: 'Prevents harmful automated actions such as accidentally blocking core routers or loopback infrastructure.',
      },
      {
        key: 'report',
        title: 'Executive Report Agent',
        accent: '#EF72C8',
        description: 'Synthesizes technical findings and next actions into a concise report stored on the incident.',
      },
    ],
  },
]

export const AgentIntelligencePage: React.FC = () => {
  const { data: incidents = [] } = useQuery({
    queryKey: ['incidents', 'agent-traces'],
    queryFn: () => listIncidentsApi({ limit: 15 }),
  })

  const [selectedId, setSelectedId] = useState<number | null>(null)
  const effectiveId = selectedId ?? incidents[0]?.id ?? null

  const { data: traces = [] } = useQuery({
    queryKey: ['incident-traces', effectiveId],
    queryFn: () => getIncidentTracesApi(effectiveId!),
    enabled: Boolean(effectiveId),
  })

  return (
    <div className="space-y-6">
      {/* Architecture Flow Overview */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl prism-metric-violet text-white flex items-center justify-center">
              <BrainCircuit className="w-5 h-5" />
            </div>
            <div>
              <CardTitle>Six-Agent Cybersecurity Intelligence Workflow</CardTitle>
              <p className="text-xs text-text-secondary">
                Phase 1 agents execute concurrently for low latency, followed sequentially by validation and executive reporting.
              </p>
            </div>
          </div>
          <Badge variant="violet">6 Coordinated Agents</Badge>
        </CardHeader>
        <CardContent className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {WORKFLOW_STAGES.map((stage, idx) => (
            <div key={stage.phase} className="space-y-3 p-4 rounded-2xl bg-canvas-secondary/75 border border-border-subtle">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-violet-intelligence">
                  {stage.phase}
                </span>
                {idx < WORKFLOW_STAGES.length - 1 && (
                  <ArrowRight className="w-4 h-4 text-text-muted hidden lg:block" />
                )}
              </div>
              {stage.agents.map((ag) => (
                <div key={ag.key} className="p-3.5 rounded-xl bg-canvas-primary border border-border-subtle space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: ag.accent }} />
                    <p className="font-display text-sm font-bold text-text-primary">{ag.title}</p>
                  </div>
                  <p className="text-xs text-text-secondary leading-relaxed">{ag.description}</p>
                </div>
              ))}
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Live Trace Inspector */}
      <Card>
        <CardHeader className="flex-wrap">
          <CardTitle>
            <GitBranch className="w-4 h-4 text-prism-mint" />
            Real Agent Execution Trace History
          </CardTitle>
          {incidents.length > 0 && (
            <select
              value={effectiveId ?? ''}
              onChange={(e) => setSelectedId(Number(e.target.value))}
              aria-label="Select incident execution run"
              className="px-3.5 py-2 rounded-xl border border-border-subtle bg-canvas-secondary text-xs sm:text-sm text-text-primary"
            >
              {incidents.map((inc) => (
                <option key={inc.id} value={inc.id}>
                  Incident #{inc.id} — {inc.attack_type} ({formatRelativeTime(inc.timestamp)})
                </option>
              ))}
            </select>
          )}
        </CardHeader>
        <CardContent className="space-y-3">
          {traces.length === 0 ? (
            <p className="text-sm text-text-secondary py-6 text-center">
              No execution traces recorded for this incident yet. Select an attack incident processed through the full multi-agent orchestrator.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {traces.map((tr) => {
                const st = getAgentStatusStyle(tr.status)
                return (
                  <div
                    key={tr.id}
                    className="p-4 rounded-2xl bg-canvas-secondary border border-border-subtle space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-bold text-text-primary capitalize flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-violet-intelligence" />
                        {tr.agent_name.replace(/_/g, ' ')} Agent
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 font-mono text-xs text-text-muted">
                          <Clock className="w-3 h-3" />
                          {tr.latency_ms.toFixed(1)}ms
                        </span>
                        <span
                          className={cn(
                            'px-2.5 py-0.5 rounded-full text-xs font-semibold border',
                            st.bg,
                            st.border,
                            st.text
                          )}
                        >
                          {st.label}
                        </span>
                      </div>
                    </div>
                    {tr.output_summary && (
                      <p className="text-xs text-text-secondary leading-relaxed">{tr.output_summary}</p>
                    )}
                    {tr.error_message && (
                      <p className="text-xs font-mono text-crimson-threat">{tr.error_message}</p>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
export default AgentIntelligencePage
