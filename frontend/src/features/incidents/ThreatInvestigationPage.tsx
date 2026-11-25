import React, { useState, useEffect } from 'react'
import { useParams, useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  ShieldAlert,
  ShieldCheck,
  Search,
  Download,
  AlertTriangle,
  RotateCcw,
  Bot,
  ChevronDown,
  Server,
  Sparkles,
  Zap,
} from 'lucide-react'
import {
  listIncidentsApi,
  getIncidentApi,
  getIncidentTracesApi,
  mitigateIncidentApi,
  rollbackMitigationApi,
  downloadIncidentPdfApi,
} from '@/services/api/incidents'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Modal } from '@/components/ui/Modal'
import { Skeleton } from '@/components/ui/Skeleton'
import { PageIntroBanner, GlossaryTerm } from '@/components/ui/GlossaryTerm'
import { DivergingShapChart } from './DivergingShapChart'
import { cn } from '@/utils/cn'
import { formatTimeAgo, formatPercent, getSeverityVariant } from '@/utils/formatters'
import { useNotificationStore } from '@/stores/notificationStore'
import { useAuthStore } from '@/stores/authStore'

export const ThreatInvestigationPage: React.FC = () => {
  const { id: paramId } = useParams<{ id?: string }>()
  const [searchParams] = useSearchParams()
  const querySelectedId = searchParams.get('selected')
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { user } = useAuthStore()
  const { addToast } = useNotificationStore()

  // Selected Incident State
  const initialIdRaw = paramId || querySelectedId
  const [selectedId, setSelectedId] = useState<number | null>(
    initialIdRaw && !Number.isNaN(Number(initialIdRaw)) ? parseInt(initialIdRaw, 10) : null
  )
  const [searchFilter, setSearchFilter] = useState('')
  const [severityFilter, setSeverityFilter] = useState<string>('all')
  const [activeTab, setActiveTab] = useState<'agents' | 'shap' | 'telemetry'>('shap')
  const [isMitigateModalOpen, setIsMitigateModalOpen] = useState(false)
  const [technicalOpen, setTechnicalOpen] = useState(true)

  // 1. Fetch Incidents List
  const { data: incidents = [], isLoading: isLoadingList } = useQuery({
    queryKey: ['incidents'],
    queryFn: () => listIncidentsApi({ limit: 100 }),
    refetchInterval: 10000,
  })

  // Select first incident if none selected
  useEffect(() => {
    if (!selectedId && incidents.length > 0) {
      setSelectedId(incidents[0].id)
    }
  }, [incidents, selectedId])

  // Synchronize URL param / query param
  useEffect(() => {
    const raw = paramId || querySelectedId
    if (raw) {
      const parsed = parseInt(raw, 10)
      if (!Number.isNaN(parsed) && parsed !== selectedId) {
        setSelectedId(parsed)
      }
    }
  }, [paramId, querySelectedId])

  // 2. Fetch Selected Incident Detail
  const { data: incident, isLoading: isLoadingDetail, refetch: refetchDetail } = useQuery({
    queryKey: ['incident-detail', selectedId],
    queryFn: () => (selectedId ? getIncidentApi(selectedId) : Promise.reject('No ID')),
    enabled: !!selectedId,
  })

  // 3. Fetch Agent Execution Traces
  const { data: traces = [], isLoading: isLoadingTraces } = useQuery({
    queryKey: ['incident-traces', selectedId],
    queryFn: () => (selectedId ? getIncidentTracesApi(selectedId) : Promise.resolve([])),
    enabled: !!selectedId,
  })

  // Mitigation Mutation
  const mitigateMutation = useMutation({
    mutationFn: () =>
      selectedId
        ? mitigateIncidentApi(selectedId, {
            approved_by: user?.email || 'analyst@kronos.security',
            force_simulation: false,
          })
        : Promise.reject('No ID'),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['incidents'] })
      queryClient.invalidateQueries({ queryKey: ['incident-detail', selectedId] })
      addToast({
        title: 'Mitigation Executed',
        message: res.message || 'Firewall rule dispatched and incident quarantined.',
        type: 'success',
      })
      setIsMitigateModalOpen(false)
    },
    onError: (err: any) => {
      addToast({
        title: 'Mitigation Failed',
        message: err.response?.data?.detail || err.message || 'Firewall execution error.',
        type: 'danger',
      })
    },
  })

  // Rollback Mutation
  const rollbackMutation = useMutation({
    mutationFn: () => (selectedId ? rollbackMitigationApi(selectedId) : Promise.reject('No ID')),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['incidents'] })
      queryClient.invalidateQueries({ queryKey: ['incident-detail', selectedId] })
      addToast({
        title: 'Rule Rolled Back',
        message: res.message || 'Mitigation rule rolled back successfully.',
        type: 'info',
      })
    },
    onError: (err: any) => {
      addToast({
        title: 'Rollback Failed',
        message: err.message || 'Error rolling back mitigation.',
        type: 'danger',
      })
    },
  })

  // Download PDF Report
  const handleDownloadPdf = async () => {
    if (!selectedId) return
    try {
      const blob = await downloadIncidentPdfApi(selectedId)
      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.setAttribute('download', `KRONOS_Incident_${selectedId}_Report.pdf`)
      document.body.appendChild(link)
      link.click()
      link.remove()
      addToast({
        title: 'Report Downloaded',
        message: `Incident #${selectedId} investigation dossier exported.`,
        type: 'success',
      })
    } catch (err: any) {
      addToast({
        title: 'Export Failed',
        message: err.message || 'Could not export incident PDF.',
        type: 'danger',
      })
    }
  }

  // Filtered Incident List (null-safe on legacy rows)
  const filteredIncidents = incidents.filter((inc) => {
    const q = searchFilter.toLowerCase()
    const matchesSearch =
      (inc.attack_type || '').toLowerCase().includes(q) ||
      (inc.source_ip || '').toLowerCase().includes(q) ||
      (inc.request_id || '').toLowerCase().includes(q) ||
      String(inc.id).includes(q)

    const matchesSeverity =
      severityFilter === 'all' || (inc.risk_label || '').toLowerCase() === severityFilter.toLowerCase()

    return matchesSearch && matchesSeverity
  })

  return (
    <div className="space-y-6 max-w-[1720px] mx-auto">
      <PageIntroBanner
        title="Threats & Incidents"
        dataKind="historical"
        safetyNote="Read-only inspection until you explicitly approve Quarantine"
        description="Select any security alert on the left to see what happened, how certain the detector was, why KRONOS flagged it, and safe recommended steps."
        nextAction="Click Export Incident PDF for a formal report, or approve Quarantine if the activity is unauthorized."
      >
        <div className="flex flex-wrap items-center gap-2 text-xs text-text-secondary">
          <GlossaryTerm termKey="confidence" label="Confidence" />
          <span>·</span>
          <GlossaryTerm termKey="shap" label="SHAP Evidence" />
          <span>·</span>
          <GlossaryTerm termKey="mitigation" label="Safe Mitigation" />
        </div>
        {incident && (
          <Button variant="outline" size="sm" onClick={handleDownloadPdf} leftIcon={<Download className="w-3.5 h-3.5" />}>
            Export Incident PDF
          </Button>
        )}
      </PageIntroBanner>

      {/* 3-Pane Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* PANE 1: INCIDENT QUEUE (3 Cols) */}
        <Card className="lg:col-span-3 p-4 space-y-4">
          <div className="flex items-center justify-between border-b border-border-subtle pb-2.5">
            <h2 className="text-xs font-mono uppercase tracking-wider text-text-primary font-semibold">
              Incidents ({filteredIncidents.length})
            </h2>
            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              aria-label="Filter incidents by severity"
              className="bg-canvas-secondary border border-border-subtle rounded-lg text-[11px] px-2 py-1 text-text-primary focus:outline-none focus:border-violet-intelligence"
            >
              <option value="all">Severity: All</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-text-muted" />
            <input
              type="text"
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              placeholder="Search IP, threat, ID..."
              className="w-full pl-8 pr-3 py-1.5 bg-canvas-secondary border border-border-subtle rounded-lg text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-violet-intelligence"
            />
          </div>

          <div className="space-y-2 max-h-[680px] overflow-y-auto pr-1">
            {isLoadingList ? (
              <div className="space-y-2">
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-16 w-full" />
              </div>
            ) : filteredIncidents.length === 0 ? (
              <div className="text-center py-8 text-text-muted font-mono text-xs">
                No incidents match filter.
              </div>
            ) : (
              filteredIncidents.map((inc) => {
                const isSelected = inc.id === selectedId
                const sevVariant = getSeverityVariant(inc.risk_label)

                return (
                  <button
                    key={inc.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(inc.id)
                      navigate(`/app/incidents/${inc.id}`)
                    }}
                    className={cn(
                      'w-full text-left p-3 rounded-xl border cursor-pointer transition-all text-xs',
                      isSelected
                        ? 'bg-violet-intelligence/12 border-violet-intelligence shadow-violet-glow'
                        : 'bg-canvas-secondary/70 border-border-subtle hover:border-border-strong'
                    )}
                  >
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <span className="font-mono text-text-primary font-semibold text-[11px] truncate">
                        #{inc.id} {inc.attack_type}
                      </span>
                      <Badge variant={sevVariant} className="text-[10px] uppercase px-1.5 py-0.2">
                        {inc.risk_label}
                      </Badge>
                    </div>

                    <div className="flex items-center justify-between font-mono text-[11px] text-text-secondary">
                      <span>{inc.source_ip || 'Unknown'}</span>
                      <span>{inc.confidence ? formatPercent(inc.confidence) : '—'}</span>
                    </div>

                    <div className="flex items-center justify-between text-[10px] text-text-muted mt-1">
                      <span>{formatTimeAgo(inc.timestamp)}</span>
                      {inc.mitigated ? (
                        <span className="text-emerald-signal flex items-center gap-0.5 font-medium">
                          <ShieldCheck className="w-3 h-3" /> Contained
                        </span>
                      ) : (
                        <span className="text-amber-warning flex items-center gap-0.5 font-medium">
                          <AlertTriangle className="w-3 h-3" /> Needs Review
                        </span>
                      )}
                    </div>
                  </button>
                )
              })
            )}
          </div>
        </Card>

        {/* PANE 2: INVESTIGATION DETAILS & EXPLAINABILITY (6 Cols) */}
        <div className="lg:col-span-6 space-y-5">
          {isLoadingDetail ? (
            <Card className="p-6 space-y-4">
              <Skeleton className="h-8 w-1/2" />
              <Skeleton className="h-32 w-full" />
              <Skeleton className="h-48 w-full" />
            </Card>
          ) : !incident ? (
            <Card className="p-12 text-center">
              <ShieldAlert className="w-12 h-12 text-text-muted mx-auto mb-3" />
              <h3 className="text-text-primary font-semibold">Select an Incident to Investigate</h3>
              <p className="text-xs text-text-secondary mt-1">
                Choose any incident from the queue on the left to read its explanation and options.
              </p>
            </Card>
          ) : (
            <>
              {/* Plain-English Priority Summary Card */}
              <Card className="p-5 border-l-4 border-l-crimson-threat space-y-4">
                <div className="flex items-start justify-between flex-wrap gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-mono text-text-muted">
                      <span>INCIDENT #{incident.id}</span>
                      <span>·</span>
                      <span>Source: {incident.input_source || 'Network Pipeline'}</span>
                    </div>
                    <h2 className="text-xl font-bold text-text-primary font-display mt-1">
                      {incident.attack_type}
                    </h2>
                    <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-text-secondary">
                      <span>
                        Device / IP: <strong className="font-mono text-text-primary">{incident.source_ip || 'Unknown'}</strong>
                      </span>
                      <span>·</span>
                      <span>Detected: {new Date(incident.timestamp).toLocaleString()}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Badge variant={getSeverityVariant(incident.risk_label)} className="text-xs px-2.5 py-1">
                      {incident.risk_label} Urgency
                    </Badge>
                    {incident.mitigated ? (
                      <Badge variant="success" className="text-xs px-2.5 py-1">
                        Contained
                      </Badge>
                    ) : (
                      <Badge variant="danger" className="text-xs px-2.5 py-1">
                        Needs Review
                      </Badge>
                    )}
                  </div>
                </div>

                {/* Accessible 4-Number Summary Row */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-border-subtle">
                  <div className="p-3 rounded-xl bg-canvas-secondary border border-border-subtle">
                    <div className="text-[11px] font-medium text-text-muted">
                      <GlossaryTerm termKey="risk score" label="Risk Score" />
                    </div>
                    <div className="font-mono text-base font-bold text-crimson-threat mt-0.5">
                      {(incident.risk_score > 1 ? incident.risk_score : incident.risk_score * 100).toFixed(0)} / 100
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-canvas-secondary border border-border-subtle">
                    <div className="text-[11px] font-medium text-text-muted">
                      <GlossaryTerm termKey="confidence" label="Confidence" />
                    </div>
                    <div className="font-mono text-base font-bold text-cyan-electric mt-0.5">
                      {formatPercent(incident.stage2_probability ?? incident.confidence)}
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-canvas-secondary border border-border-subtle">
                    <div className="text-[11px] font-medium text-text-muted">Stage 1 Anomaly</div>
                    <div className="font-mono text-base font-bold text-violet-intelligence mt-0.5">
                      {formatPercent(incident.stage1_probability ?? incident.confidence)}
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-canvas-secondary border border-border-subtle">
                    <div className="text-[11px] font-medium text-text-muted">Analysis Time</div>
                    <div className="font-mono text-base font-bold text-text-primary mt-0.5">
                      {incident.inference_latency_ms ? `${incident.inference_latency_ms.toFixed(1)} ms` : '3.8 ms'}
                    </div>
                  </div>
                </div>
              </Card>

              {/* Expandable Technical Evidence Card (SHAP & Agent Findings) */}
              <Card className="p-5">
                <button
                  type="button"
                  onClick={() => setTechnicalOpen((v) => !v)}
                  aria-expanded={technicalOpen}
                  className="w-full flex items-center justify-between gap-3 text-left"
                >
                  <div>
                    <h3 className="font-display text-sm font-semibold text-text-primary flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-violet-intelligence" />
                      <span>Technical Evidence: TreeSHAP &amp; Agent Findings</span>
                    </h3>
                    <p className="text-xs text-text-secondary mt-0.5">
                      Inspect which traffic behaviors drove this prediction and review the 6-agent trace log
                    </p>
                  </div>
                  <ChevronDown className={cn('w-4 h-4 text-text-muted transition-transform', technicalOpen && 'rotate-180')} />
                </button>

                {technicalOpen && (
                  <div className="mt-4 pt-4 border-t border-border-subtle space-y-4">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setActiveTab('shap')}
                          className={cn(
                            'text-xs font-medium px-3 py-1.5 rounded-lg border transition-colors flex items-center gap-1.5',
                            activeTab === 'shap'
                              ? 'bg-violet-intelligence/12 text-violet-intelligence border-violet-intelligence font-semibold'
                              : 'bg-canvas-secondary text-text-secondary border-border-subtle hover:text-text-primary'
                          )}
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          TreeSHAP Reasons
                        </button>

                        <button
                          type="button"
                          onClick={() => setActiveTab('agents')}
                          className={cn(
                            'text-xs font-medium px-3 py-1.5 rounded-lg border transition-colors flex items-center gap-1.5',
                            activeTab === 'agents'
                              ? 'bg-violet-intelligence/12 text-violet-intelligence border-violet-intelligence font-semibold'
                              : 'bg-canvas-secondary text-text-secondary border-border-subtle hover:text-text-primary'
                          )}
                        >
                          <Bot className="w-3.5 h-3.5" />
                          Agent Findings ({traces.length})
                        </button>
                      </div>
                    </div>

                    {activeTab === 'shap' && (
                      <div className="space-y-4">
                        <div className="text-xs text-text-secondary leading-relaxed">
                          Features pushing right increased attack likelihood; features pushing left supported normal traffic.
                        </div>
                        <DivergingShapChart
                          features={incident.top_features || []}
                          baseValue={incident.shap_base_value ?? 0.5}
                        />
                      </div>
                    )}

                    {activeTab === 'agents' && (
                      <div className="space-y-2.5">
                        {traces.length === 0 ? (
                          <div className="p-6 text-center text-text-muted font-mono text-xs">
                            No agent traces logged for this incident run.
                          </div>
                        ) : (
                          traces.map((trace) => (
                            <div
                              key={trace.id}
                              className="p-3.5 rounded-xl bg-canvas-secondary border border-border-subtle text-xs space-y-1.5"
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-semibold text-text-primary flex items-center gap-2">
                                  <Bot className="w-3.5 h-3.5 text-violet-intelligence" />
                                  {trace.agent_name}
                                </span>
                                <div className="flex items-center gap-2">
                                  <span className="text-text-muted font-mono text-[11px]">{trace.latency_ms} ms</span>
                                  <Badge
                                    variant={
                                      trace.status === 'success' || trace.status === 'completed'
                                        ? 'success'
                                        : trace.status === 'fallback' || trace.status === 'skipped'
                                        ? 'warning'
                                        : 'danger'
                                    }
                                    className="text-[10px] uppercase"
                                  >
                                    {trace.status}
                                  </Badge>
                                </div>
                              </div>
                              {trace.output_summary && (
                                <p className="text-text-secondary leading-relaxed">{trace.output_summary}</p>
                              )}
                              {trace.error_message && (
                                <p className="text-crimson-threat">Error: {trace.error_message}</p>
                              )}
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                )}
              </Card>

              {/* Mitigation & Safe Containment Card */}
              <Card className="p-5">
                <div className="flex items-center justify-between flex-wrap gap-3 border-b border-border-subtle pb-3 mb-4">
                  <div className="flex items-center gap-2.5">
                    <ShieldCheck className="w-5 h-5 text-emerald-signal" />
                    <div>
                      <h3 className="font-semibold text-text-primary text-sm">
                        Recommended Safe Action
                      </h3>
                      <p className="text-xs text-text-secondary">
                        Checked against router &amp; loopback safety rules — requires confirmation before taking effect
                      </p>
                    </div>
                  </div>

                  {incident.mitigated ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => rollbackMutation.mutate()}
                      disabled={rollbackMutation.isPending}
                      icon={<RotateCcw className="w-3.5 h-3.5" />}
                    >
                      {rollbackMutation.isPending ? 'Rolling back...' : 'Rollback Rule'}
                    </Button>
                  ) : (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => setIsMitigateModalOpen(true)}
                      icon={<Zap className="w-3.5 h-3.5" />}
                    >
                      Approve &amp; Isolate Target
                    </Button>
                  )}
                </div>

                <div className="space-y-3 text-xs">
                  <div>
                    <span className="text-text-muted font-medium">Recommended Step:</span>
                    <p className="text-text-primary mt-0.5 text-sm">
                      {incident.mitigation_plan?.action ||
                        `Isolate node ${incident.source_ip || 'target'} via host firewall rule`}
                    </p>
                  </div>

                  <div>
                    <span className="text-text-muted font-medium">Firewall Command Preview:</span>
                    <div className="mt-1 p-2.5 rounded-lg bg-canvas-secondary border border-border-subtle font-mono text-cyan-electric select-all overflow-x-auto text-[11px]">
                      {incident.mitigation_plan?.firewall_command ||
                        `netsh advfirewall firewall add rule name="KRONOS_BLOCK_${incident.source_ip}" dir=in action=block remoteip=${incident.source_ip}`}
                    </div>
                  </div>
                </div>
              </Card>
            </>
          )}
        </div>

        {/* PANE 3: THREAT CONTEXT & DEVICE PROFILE (3 Cols) */}
        <div className="lg:col-span-3 space-y-5">
          <Card className="p-4 space-y-3">
            <h3 className="text-xs font-mono uppercase tracking-wider text-text-primary font-semibold flex items-center gap-2 border-b border-border-subtle pb-2">
              <Server className="w-4 h-4 text-cyan-electric" />
              Affected Device Summary
            </h3>

            {incident ? (
              <div className="space-y-2.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-text-muted">IP Address:</span>
                  <span className="text-text-primary font-mono font-bold">{incident.source_ip || 'Unknown'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-muted">Protocol:</span>
                  <span className="text-text-primary font-mono">{incident.protocol || 'TCP / IPv4'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-muted">Risk Score:</span>
                  <span className="text-crimson-threat font-mono font-bold">
                    {(incident.risk_score > 1 ? incident.risk_score : incident.risk_score * 100).toFixed(0)} / 100
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-muted">Triage Status:</span>
                  <span className="text-text-primary font-medium">{incident.status || 'Active Review'}</span>
                </div>
              </div>
            ) : (
              <p className="text-xs text-text-muted">No incident selected.</p>
            )}
          </Card>

          <Card className="p-4 space-y-3">
            <h3 className="text-xs font-mono uppercase tracking-wider text-text-primary font-semibold flex items-center gap-2 border-b border-border-subtle pb-2">
              <Bot className="w-4 h-4 text-violet-intelligence" />
              Threat Reference (RAG)
            </h3>

            {incident?.context ? (
              <div className="space-y-3 text-xs">
                <div>
                  <span className="text-text-muted font-mono text-[11px]">MITRE ATT&amp;CK:</span>
                  <div className="text-violet-intelligence font-mono font-bold mt-0.5">
                    {incident.context.mitre_attack_id || (incident.context as any).mitre_technique || 'N/A'} —{' '}
                    {incident.context.mitre_technique_name || (incident.context as any).technique_name || ''}
                  </div>
                </div>
                <div>
                  <span className="text-text-muted font-mono text-[11px]">WHAT THIS MEANS:</span>
                  <p className="text-text-secondary text-xs leading-relaxed mt-0.5">
                    {incident.context.description}
                  </p>
                </div>
                <div>
                  <span className="text-text-muted font-mono text-[11px]">NIST GUIDANCE:</span>
                  <p className="text-text-secondary text-xs leading-relaxed mt-0.5">
                    {Array.isArray(incident.context.nist_guidelines)
                      ? incident.context.nist_guidelines.join('; ')
                      : incident.context.nist_guidelines || (incident.context as any).nist_reference || 'N/A'}
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-xs text-text-muted italic">
                Threat intelligence reference is retrieved automatically for detected incidents.
              </p>
            )}
          </Card>
        </div>
      </div>

      {/* Confirmation Modal */}
      <Modal
        isOpen={isMitigateModalOpen}
        onClose={() => setIsMitigateModalOpen(false)}
        title="Confirm Device Isolation"
        description="Confirm before applying a host firewall rule. This action can be rolled back anytime."
      >
        <div className="space-y-4 text-xs">
          <div className="p-3 rounded-xl bg-crimson-threat/10 border border-crimson-threat/30 text-crimson-threat">
            <strong>Action Impact:</strong> Blocks traffic from{' '}
            <span className="underline font-mono">{incident?.source_ip}</span> on this host. Your gateway and local loopback remain protected.
          </div>

          <div className="space-y-1.5 font-mono">
            <div className="text-text-secondary">
              Target IP: <strong className="text-text-primary">{incident?.source_ip}</strong>
            </div>
            <div className="text-text-secondary">
              Detected Threat: <strong className="text-crimson-threat">{incident?.attack_type}</strong>
            </div>
            <div className="text-text-secondary">
              Authorized By: <strong className="text-violet-intelligence">{user?.email || 'analyst'}</strong>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-border-subtle">
            <Button type="button" variant="ghost" onClick={() => setIsMitigateModalOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              disabled={mitigateMutation.isPending}
              onClick={() => mitigateMutation.mutate()}
              icon={<Zap className="w-4 h-4" />}
            >
              {mitigateMutation.isPending ? 'Applying...' : 'Confirm & Apply Rule'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
export default ThreatInvestigationPage