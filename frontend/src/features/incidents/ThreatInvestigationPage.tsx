import React, { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  ShieldAlert,
  Search,
  Download,
  ArrowRight,
  BrainCircuit,
  BarChart3,
  BookOpen,
  FileText,
  Clock,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Skeleton } from '@/components/ui/Skeleton'
import { DivergingShapChart } from './DivergingShapChart'
import {
  downloadIncidentPdfApi,
  getIncidentApi,
  getIncidentTracesApi,
  listIncidentsApi,
} from '@/services/api/incidents'
import {
  describeAttackPlainly,
  formatPercent,
  formatRelativeTime,
  formatTimestamp,
} from '@/utils/formatters'
import { getAgentStatusStyle } from '@/utils/statusTheme'
import { useNotificationStore } from '@/stores/notificationStore'
import { cn } from '@/utils/cn'

export const ThreatInvestigationPage: React.FC = () => {
  const { id } = useParams<{ id?: string }>()
  const navigate = useNavigate()
  const addToast = useNotificationStore((s) => s.addToast)

  const [search, setSearch] = useState('')
  const [activeTab, setActiveTab] = useState<'explain' | 'agents' | 'rag' | 'timeline'>('explain')
  const [downloadingPdf, setDownloadingPdf] = useState(false)

  const { data: incidents = [], isLoading: loadingList } = useQuery({
    queryKey: ['incidents', 'all'],
    queryFn: () => listIncidentsApi({ limit: 80 }),
    refetchInterval: 10000,
  })

  const filteredIncidents = incidents.filter(
    (inc) =>
      inc.attack_type.toLowerCase().includes(search.toLowerCase()) ||
      (inc.source_ip || '').toLowerCase().includes(search.toLowerCase()) ||
      String(inc.id).includes(search.trim())
  )

  const selectedId = id ? Number(id) : filteredIncidents[0]?.id ?? null

  const { data: detail, isLoading: loadingDetail } = useQuery({
    queryKey: ['incident', selectedId],
    queryFn: () => getIncidentApi(selectedId!),
    enabled: Boolean(selectedId),
  })

  const { data: traces = [] } = useQuery({
    queryKey: ['incident-traces', selectedId],
    queryFn: () => getIncidentTracesApi(selectedId!),
    enabled: Boolean(selectedId),
  })

  const handleDownloadPdf = async () => {
    if (!selectedId) return
    setDownloadingPdf(true)
    try {
      const blob = await downloadIncidentPdfApi(selectedId)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `kronos_incident_${selectedId}.pdf`
      a.click()
      URL.revokeObjectURL(url)
      addToast({ type: 'success', title: 'PDF Exported', message: `Saved incident report #${selectedId}.` })
    } catch {
      addToast({ type: 'danger', title: 'Export Failed', message: 'Unable to download PDF report.' })
    } finally {
      setDownloadingPdf(false)
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Queue Panel */}
      <Card className="lg:col-span-4 xl:col-span-3">
        <CardHeader>
          <CardTitle>Alert Queue ({filteredIncidents.length})</CardTitle>
        </CardHeader>
        <CardContent className="p-4 space-y-3">
          <Input
            placeholder="Filter attack or IP..."
            leftIcon={<Search className="w-4 h-4" />}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />

          <div className="space-y-2 max-h-[620px] overflow-y-auto pr-1">
            {loadingList ? (
              <>
                <Skeleton className="h-20" />
                <Skeleton className="h-20" />
                <Skeleton className="h-20" />
              </>
            ) : filteredIncidents.length === 0 ? (
              <p className="text-xs text-text-secondary text-center py-8">
                No incidents matched your filter.
              </p>
            ) : (
              filteredIncidents.map((inc) => {
                const selected = inc.id === selectedId
                return (
                  <button
                    key={inc.id}
                    type="button"
                    onClick={() => navigate(`/app/incidents/${inc.id}`)}
                    className={cn(
                      'w-full p-3.5 rounded-2xl border text-left transition-all space-y-1.5',
                      selected
                        ? 'bg-prism-violet/10 border-prism-violet shadow-sm'
                        : 'bg-canvas-secondary/50 border-border-subtle hover:bg-canvas-secondary'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-xs sm:text-sm font-bold text-text-primary truncate">
                        #{inc.id} {inc.attack_type}
                      </span>
                      <Badge variant="severity" severity={inc.risk_label} />
                    </div>
                    <p className="font-mono text-[11px] text-text-secondary truncate">
                      {inc.source_ip}
                    </p>
                    <div className="flex items-center justify-between text-[11px] text-text-muted">
                      <span>{formatPercent(inc.confidence)} confidence</span>
                      <span>{formatRelativeTime(inc.timestamp)}</span>
                    </div>
                  </button>
                )
              })
            )}
          </div>
        </CardContent>
      </Card>

      {/* Right Investigation Workbench */}
      <div className="lg:col-span-8 xl:col-span-9 space-y-6">
        {!selectedId ? (
          <Card className="p-10 text-center space-y-2">
            <CheckCircle2 className="w-10 h-10 text-emerald-signal mx-auto" />
            <h2 className="font-display text-lg font-bold text-text-primary">No incident selected</h2>
            <p className="text-sm text-text-secondary">
              Select a detection from the queue on the left to inspect explanations and agent notes.
            </p>
          </Card>
        ) : loadingDetail || !detail ? (
          <div className="space-y-4">
            <Skeleton className="h-44" />
            <Skeleton className="h-72" />
          </div>
        ) : (
          <>
            {/* Plain-English Summary First */}
            <Card>
              <CardHeader className="flex-wrap">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <ShieldAlert className="w-5 h-5 text-crimson-threat" />
                    <h2 className="font-display text-xl font-extrabold text-text-primary">
                      Incident #{detail.id}: {detail.attack_type}
                    </h2>
                    <Badge variant="severity" severity={detail.risk_label} dot />
                    <Badge variant="outline">{detail.status || 'Detected'}</Badge>
                  </div>
                  <p className="text-xs text-text-secondary">
                    Detected {formatTimestamp(detail.timestamp)} • Origin:{' '}
                    <span className="font-semibold text-text-primary">
                      {detail.source || detail.input_source || 'live'}
                    </span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <Button
                    variant="secondary"
                    size="sm"
                    isLoading={downloadingPdf}
                    onClick={handleDownloadPdf}
                    leftIcon={<Download className="w-3.5 h-3.5" />}
                  >
                    Export PDF
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => navigate(`/app/response?incident=${detail.id}`)}
                    rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                  >
                    Respond &amp; Mitigate
                  </Button>
                </div>
              </CardHeader>

              <CardContent className="grid grid-cols-1 md:grid-cols-12 gap-4">
                <div className="md:col-span-7 p-4 rounded-2xl bg-canvas-secondary border border-border-subtle space-y-2.5">
                  <span className="text-xs font-bold uppercase tracking-wider text-violet-intelligence">
                    Plain-English Assessment
                  </span>
                  <p className="text-sm text-text-primary leading-relaxed font-medium">
                    {detail.executive_summary || describeAttackPlainly(detail.attack_type)}
                  </p>
                  {detail.mitigation_plan?.action && (
                    <p className="text-xs text-text-secondary pt-1 border-t border-border-subtle">
                      <strong className="text-text-primary">Suggested Next Step:</strong>{' '}
                      {detail.mitigation_plan.action} — Target:{' '}
                      <span className="font-mono">{detail.mitigation_plan.target}</span>
                    </p>
                  )}
                </div>

                <div className="md:col-span-5 grid grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-2xl bg-canvas-secondary border border-border-subtle">
                    <p className="text-[11px] font-semibold text-text-secondary">Affected Device / IP</p>
                    <p className="font-mono text-xs font-bold text-text-primary mt-1 break-all">
                      {detail.source_ip}
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-canvas-secondary border border-border-subtle">
                    <p className="text-[11px] font-semibold text-text-secondary">Risk Score</p>
                    <p className="font-display text-xl font-extrabold text-crimson-threat mt-0.5">
                      {detail.risk_score?.toFixed(1) ?? '—'} / 100
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-canvas-secondary border border-border-subtle">
                    <p className="text-[11px] font-semibold text-text-secondary">Stage 1 Confidence</p>
                    <p className="font-display text-base font-extrabold text-text-primary mt-0.5">
                      {formatPercent(detail.stage1_probability ?? detail.confidence)}
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-canvas-secondary border border-border-subtle">
                    <p className="text-[11px] font-semibold text-text-secondary">Stage 2 Certainty</p>
                    <p className="font-display text-base font-extrabold text-text-primary mt-0.5">
                      {formatPercent(detail.stage2_probability ?? detail.confidence)}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Sub-Tabs for SHAP, Agents, Threat Intel & Timeline */}
            <div
              role="tablist"
              aria-label="Investigation detail tabs"
              className="inline-flex flex-wrap gap-1.5 p-1.5 rounded-2xl bg-canvas-primary border border-border-subtle shadow-sm"
            >
              {[
                { id: 'explain', label: 'Explanation & SHAP', icon: BarChart3 },
                { id: 'agents', label: '6-Agent Findings', icon: BrainCircuit },
                { id: 'rag', label: 'Threat Knowledge', icon: BookOpen },
                { id: 'timeline', label: 'Latencies & Notes', icon: Clock },
              ].map((t) => {
                const Icon = t.icon
                const active = activeTab === t.id
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveTab(t.id as any)}
                    className={cn(
                      'flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all',
                      active
                        ? 'kronos-btn-primary text-white shadow-sm'
                        : 'text-text-secondary hover:text-text-primary'
                    )}
                  >
                    <Icon className="w-4 h-4" />
                    {t.label}
                  </button>
                )
              })}
            </div>

            {activeTab === 'explain' && (
              <Card>
                <CardHeader>
                  <div>
                    <CardTitle>TreeSHAP Feature Attribution</CardTitle>
                    <p className="text-xs text-text-secondary mt-0.5">
                      Top measured network flow properties influencing why Stage 1 / Stage 2 flagged this event.
                    </p>
                  </div>
                  <Badge variant="violet">{detail.top_features?.length || 0} drivers</Badge>
                </CardHeader>
                <CardContent>
                  <DivergingShapChart
                    features={detail.top_features || []}
                    baseValue={detail.shap_base_value}
                  />
                </CardContent>
              </Card>
            )}

            {activeTab === 'agents' && (
              <Card>
                <CardHeader>
                  <CardTitle>Multi-Agent Execution Traces</CardTitle>
                  <Badge variant="info">{traces.length} traces logged</Badge>
                </CardHeader>
                <CardContent className="space-y-3">
                  {traces.length === 0 ? (
                    <div className="p-6 rounded-2xl bg-canvas-secondary text-sm text-text-secondary flex items-center gap-3">
                      <AlertTriangle className="w-5 h-5 text-amber-warning shrink-0" />
                      <span>
                        No recorded agent execution traces for this incident ID yet (e.g., fast-path flow or pending asynchronous orchestrator run).
                      </span>
                    </div>
                  ) : (
                    traces.map((tr) => {
                      const st = getAgentStatusStyle(tr.status)
                      return (
                        <div
                          key={tr.id}
                          className="p-4 rounded-2xl bg-canvas-secondary border border-border-subtle space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-display text-sm font-bold text-text-primary capitalize">
                              {tr.agent_name.replace(/_/g, ' ')} Agent
                            </span>
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs text-text-muted">
                                {tr.latency_ms.toFixed(1)} ms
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
                            <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
                              {tr.output_summary}
                            </p>
                          )}
                          {tr.error_message && (
                            <p className="text-xs text-crimson-threat font-mono">{tr.error_message}</p>
                          )}
                        </div>
                      )
                    })
                  )}
                </CardContent>
              </Card>
            )}

            {activeTab === 'rag' && (
              <Card>
                <CardHeader>
                  <CardTitle>MITRE ATT&amp;CK, NIST &amp; CISA Threat Context</CardTitle>
                  {detail.context?.mitre_attack_id && (
                    <Badge variant="violet">{detail.context.mitre_attack_id}</Badge>
                  )}
                </CardHeader>
                <CardContent className="space-y-4 text-sm">
                  {!detail.context ? (
                    <p className="text-text-secondary">
                      No structured threat intelligence document was attached to this record.
                    </p>
                  ) : (
                    <>
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-text-secondary">
                          Description
                        </p>
                        <p className="text-text-primary mt-1 leading-relaxed">
                          {detail.context.description}
                        </p>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="p-4 rounded-2xl bg-canvas-secondary border border-border-subtle">
                          <p className="text-xs font-bold text-violet-intelligence">NIST Guidelines</p>
                          <p className="text-xs text-text-secondary mt-1 leading-relaxed">
                            {detail.context.nist_guidelines}
                          </p>
                        </div>
                        <div className="p-4 rounded-2xl bg-canvas-secondary border border-border-subtle">
                          <p className="text-xs font-bold text-emerald-signal">CISA Advisories</p>
                          <p className="text-xs text-text-secondary mt-1 leading-relaxed">
                            {detail.context.cisa_advisories}
                          </p>
                        </div>
                      </div>
                    </>
                  )}
                </CardContent>
              </Card>
            )}

            {activeTab === 'timeline' && (
              <Card>
                <CardHeader>
                  <CardTitle>Inspection Latencies &amp; Operator Notes</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div className="p-3.5 rounded-2xl bg-canvas-secondary border border-border-subtle">
                      <p className="text-text-secondary">ML Inference Time</p>
                      <p className="font-display text-lg font-extrabold text-text-primary mt-1">
                        {detail.inference_latency_ms ? `${detail.inference_latency_ms.toFixed(1)} ms` : '—'}
                      </p>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-canvas-secondary border border-border-subtle">
                      <p className="text-text-secondary">TreeSHAP Time</p>
                      <p className="font-display text-lg font-extrabold text-text-primary mt-1">
                        {detail.shap_latency_ms ? `${detail.shap_latency_ms.toFixed(1)} ms` : '—'}
                      </p>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-canvas-secondary border border-border-subtle">
                      <p className="text-text-secondary">Total Pipeline Time</p>
                      <p className="font-display text-lg font-extrabold text-violet-intelligence mt-1">
                        {detail.pipeline_latency_ms ? `${detail.pipeline_latency_ms.toFixed(1)} ms` : '—'}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-bold uppercase tracking-wider text-text-secondary flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5" />
                      Recorded Analyst Notes ({detail.notes?.length || 0})
                    </p>
                    {!detail.notes || detail.notes.length === 0 ? (
                      <p className="text-xs text-text-secondary">
                        No notes yet. Use Response Center to record investigation findings or updates.
                      </p>
                    ) : (
                      detail.notes.map((n) => (
                        <div
                          key={n.id}
                          className="p-3.5 rounded-2xl bg-canvas-secondary border border-border-subtle space-y-1 text-xs"
                        >
                          <div className="flex justify-between text-text-muted">
                            <span className="font-semibold text-text-primary">{n.author_email}</span>
                            <span>{formatTimestamp(n.created_at)}</span>
                          </div>
                          <p className="text-text-secondary">{n.note}</p>
                        </div>
                      ))
                    )}
                  </div>
                </CardContent>
              </Card>
            )}
          </>
        )}
      </div>
    </div>
  )
}
export default ThreatInvestigationPage
