import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  ShieldCheck,
  RotateCcw,
  ArrowRight,
  Filter,
  Search,
  Zap,
  MessageSquarePlus,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  XCircle,
} from 'lucide-react'
import {
  listIncidentsApi,
  rollbackMitigationApi,
  mitigateIncidentApi,
  updateIncidentStatusApi,
  listIncidentNotesApi,
  addIncidentNoteApi,
} from '@/services/api/incidents'
import type { IncidentSummary } from '@/services/api/types'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { Skeleton } from '@/components/ui/Skeleton'
import { GlossaryTerm, PageIntroBanner } from '@/components/ui/GlossaryTerm'
import { formatTimeAgo } from '@/utils/formatters'
import { useNotificationStore } from '@/stores/notificationStore'
import { useAuthStore } from '@/stores/authStore'

const ATTACK_RECOMMENDATIONS: Record<string, string> = {
  'ddos-syn': 'Drop inbound SYN bursts from offender IP and tighten TCP SYN backlog limits.',
  'ddos-udp': 'Throttle high-rate UDP floods at the host firewall and verify device UDP sockets.',
  'mirai': 'Quarantine host immediately, audit default credentials, and inspect outbound C2 sockets.',
  'port_scan': 'Block reconnaissance probe source IP and verify exposed management ports.',
  'dns_spoofing': 'Isolate spoofed responder IP and flush local DNS resolver cache.',
}

function getRecommendation(attackType?: string | null): string {
  const normalized = (attackType || '').toLowerCase()
  for (const [k, text] of Object.entries(ATTACK_RECOMMENDATIONS)) {
    if (normalized.includes(k)) return text
  }
  return 'Inspect TreeSHAP features and apply targeted isolation if host behavior is unauthorized.'
}

export const ResponseCenterPage: React.FC = () => {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { user } = useAuthStore()
  const { addToast } = useNotificationStore()

  const canRespond = user?.role === 'admin' || user?.role === 'analyst'

  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'mitigated' | 'active' | 'investigating' | 'resolved' | 'dismissed'>('all')
  const [noteIncident, setNoteIncident] = useState<IncidentSummary | null>(null)
  const [noteDraft, setNoteDraft] = useState('')
  const [confirmQuarantineIncident, setConfirmQuarantineIncident] = useState<IncidentSummary | null>(null)

  const {
    data: incidents = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['incidents'],
    queryFn: () => listIncidentsApi({ limit: 100 }),
    refetchInterval: 8000,
  })

  const { data: selectedNotes = [], refetch: refetchNotes } = useQuery({
    queryKey: ['incident-notes', noteIncident?.id],
    queryFn: () => listIncidentNotesApi(noteIncident!.id),
    enabled: Boolean(noteIncident?.id),
  })

  const rollbackMutation = useMutation({
    mutationFn: (id: number) => rollbackMitigationApi(id),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['incidents'] })
      addToast({
        title: 'Rule Rolled Back',
        message: res.message || 'Host firewall rule removed successfully.',
        type: 'info',
      })
    },
    onError: (err: any) => {
      addToast({
        title: 'Rollback Failed',
        message: err?.response?.data?.detail || err.message || 'Failed to rollback rule.',
        type: 'danger',
      })
    },
  })

  const mitigateMutation = useMutation({
    mutationFn: (id: number) =>
      mitigateIncidentApi(id, {
        approved_by: user?.email || 'analyst@kronos.local',
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['incidents'] })
      addToast({
        title: 'Quarantine Applied',
        message: res.message || 'Firewall rule dispatched.',
        type: 'success',
      })
    },
    onError: (err: any) => {
      addToast({
        title: 'Mitigation Failed',
        message: err?.response?.data?.detail || err.message || 'Error applying firewall rule.',
        type: 'danger',
      })
    },
  })

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: string }) => updateIncidentStatusApi(id, { status }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['incidents'] })
      addToast({
        title: 'Status Updated',
        message: `Incident #${res.incident_id} moved to ${res.status}.`,
        type: 'info',
      })
    },
    onError: (err: any) => {
      addToast({
        title: 'Status Update Failed',
        message: err?.response?.data?.detail || err.message || 'Could not update status.',
        type: 'danger',
      })
    },
  })

  const addNoteMutation = useMutation({
    mutationFn: ({ id, note }: { id: number; note: string }) => addIncidentNoteApi(id, note),
    onSuccess: () => {
      setNoteDraft('')
      refetchNotes()
      queryClient.invalidateQueries({ queryKey: ['incidents'] })
      addToast({ title: 'Note Added', message: 'Analyst investigation note recorded.', type: 'success' })
    },
    onError: (err: any) => {
      addToast({
        title: 'Note Failed',
        message: err?.response?.data?.detail || err.message || 'Unable to save note.',
        type: 'danger',
      })
    },
  })

  const metrics = useMemo(() => {
    const mitigated = incidents.filter((i) => i.mitigated).length
    const resolved = incidents.filter((i) => (i.status || '').toLowerCase() === 'resolved').length
    const dismissed = incidents.filter((i) => (i.status || '').toLowerCase() === 'dismissed').length
    const pending = incidents.filter((i) => {
      const st = (i.status || '').toLowerCase()
      return !i.mitigated && st !== 'resolved' && st !== 'dismissed'
    }).length
    return { mitigated, resolved, dismissed, pending }
  }, [incidents])

  const filteredIncidents = useMemo(() => {
    const q = searchTerm.trim().toLowerCase()
    return incidents.filter((i) => {
      const srcIp = (i.source_ip || '').toLowerCase()
      const atk = (i.attack_type || '').toLowerCase()
      const reqId = (i.request_id || '').toLowerCase()
      const st = (i.status || '').toLowerCase()

      const matchesSearch = !q || srcIp.includes(q) || atk.includes(q) || reqId.includes(q) || String(i.id) === q
      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'mitigated' && i.mitigated) ||
        (statusFilter === 'active' && !i.mitigated && st !== 'resolved' && st !== 'dismissed') ||
        (statusFilter === 'investigating' && st === 'investigating') ||
        (statusFilter === 'resolved' && st === 'resolved') ||
        (statusFilter === 'dismissed' && st === 'dismissed')

      return matchesSearch && matchesStatus
    })
  }, [incidents, searchTerm, statusFilter])

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs uppercase tracking-widest text-aurora-cyan">
              Response
            </span>
            <span className="text-text-tertiary">/</span>
            <span className="text-xs text-text-secondary">Mitigation &amp; Lifecycle Hub</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-text-primary font-display flex items-center gap-3">
            <ShieldCheck className="w-6 h-6 text-status-safe" />
            Incident Response Center
          </h1>
          <p className="text-sm text-text-secondary mt-1">
            Human-in-the-loop containment, lifecycle triage, analyst notes, and idempotent firewall rollback
          </p>
        </div>

        <Button
          size="sm"
          variant="outline"
          onClick={() => refetch()}
          icon={<RefreshCw className="w-3.5 h-3.5" />}
        >
          Refresh Queue
        </Button>
      </div>

      <PageIntroBanner
        title="How Containment Works"
        dataKind="mixed"
        safetyNote="Confirmation required before blocking · Reversible rollback"
        description={
          <>
            Review flagged devices, verify recommended actions, and apply{' '}
            <GlossaryTerm termKey="mitigation" label="safe containment" /> only when you are ready.
            Router and gateway addresses remain protected, and every quarantine rule can be rolled back in one click.
          </>
        }
        nextAction="Inspect an active incident recommendation below, click Quarantine to review impact, or Rollback if already isolated."
      />

      {/* Response Metrics Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="p-4 border-l-4 border-l-emerald-500">
          <div className="text-xs font-mono text-text-secondary uppercase">Quarantines Active</div>
          <div className="text-2xl font-bold font-mono text-status-safe mt-1 tabular-nums">
            {metrics.mitigated}
          </div>
          <div className="text-[11px] text-text-tertiary mt-0.5">Host firewall rules enforced</div>
        </Card>

        <Card className="p-4 border-l-4 border-l-rose-500">
          <div className="text-xs font-mono text-text-secondary uppercase">Pending Action</div>
          <div className="text-2xl font-bold font-mono text-crimson-threat mt-1 tabular-nums">
            {metrics.pending}
          </div>
          <div className="text-[11px] text-text-tertiary mt-0.5">Awaiting analyst review</div>
        </Card>

        <Card className="p-4 border-l-4 border-l-cyan-500">
          <div className="text-xs font-mono text-text-secondary uppercase">Resolved Cases</div>
          <div className="text-2xl font-bold font-mono text-aurora-cyan mt-1 tabular-nums">
            {metrics.resolved}
          </div>
          <div className="text-[11px] text-text-tertiary mt-0.5">Verified closure ({metrics.dismissed} dismissed)</div>
        </Card>

        <Card className="p-4 border-l-4 border-l-amber-500">
          <div className="text-xs font-mono text-text-secondary uppercase">Gateway Guardrail</div>
          <div className="text-2xl font-bold font-mono text-aurora-amber mt-1">Protected</div>
          <div className="text-[11px] text-text-tertiary mt-0.5">Default gateway &amp; loopback safe</div>
        </Card>
      </div>

      {/* Filter and Search Bar */}
      <Card className="p-4">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="relative flex-1 w-full">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-text-tertiary" />
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filter by IP, attack classification, incident ID, or request ID..."
              className="pl-9 font-sans"
            />
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <Filter className="w-3.5 h-3.5 text-text-secondary" />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="bg-canvas-elevated border border-border-default rounded-lg text-xs px-3 py-2 text-text-primary focus:outline-none focus:border-aurora-cyan font-mono w-full sm:w-auto"
            >
              <option value="all">Status: All Incidents</option>
              <option value="active">Pending Triage / Unmitigated</option>
              <option value="investigating">Investigating</option>
              <option value="mitigated">Quarantined (Active Block)</option>
              <option value="resolved">Resolved</option>
              <option value="dismissed">Dismissed / False Positive</option>
            </select>
          </div>
        </div>
      </Card>

      {isError && (
        <Card className="p-4 border border-crimson-threat/40 bg-crimson-threat/5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs text-crimson-threat">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>Failed to load response queue: {(error as Error)?.message || 'Backend unavailable'}</span>
          </div>
          <Button size="sm" variant="outline" onClick={() => refetch()}>
            Retry
          </Button>
        </Card>
      )}

      {/* Containment & Triage Table */}
      <Card className="p-5">
        {isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead className="bg-canvas-elevated text-text-secondary border-b border-border-subtle">
                <tr>
                  <th className="py-2.5 px-3">Target Node</th>
                  <th className="py-2.5 px-3">Attack &amp; Recommendation</th>
                  <th className="py-2.5 px-3">Lifecycle State</th>
                  <th className="py-2.5 px-3">Timestamp</th>
                  <th className="py-2.5 px-3 text-right">Response Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle font-sans">
                {filteredIncidents.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-text-tertiary font-mono">
                      No incident records matched your current filter.
                    </td>
                  </tr>
                ) : (
                  filteredIncidents.map((inc) => {
                    const statusLower = (inc.status || 'Detected').toLowerCase()
                    const badgeVariant = inc.mitigated
                      ? 'success'
                      : statusLower === 'resolved'
                      ? 'info'
                      : statusLower === 'dismissed'
                      ? 'neutral'
                      : statusLower === 'investigating'
                      ? 'warning'
                      : 'danger'

                    return (
                      <tr key={inc.id} className="hover:bg-canvas-hover/60 transition-colors">
                        <td className="py-3 px-3 font-mono font-bold text-text-primary align-top">
                          <div>{inc.source_ip || 'Unknown Source'}</div>
                          <div className="text-[10px] font-normal text-text-tertiary mt-0.5">
                            Incident #{inc.id}
                          </div>
                        </td>

                        <td className="py-3 px-3 align-top max-w-md">
                          <div className="font-semibold text-crimson-threat">
                            {inc.attack_type || 'Unknown'}
                          </div>
                          <div className="text-[11px] text-text-secondary mt-0.5">
                            {getRecommendation(inc.attack_type)}
                          </div>
                        </td>

                        <td className="py-3 px-3 align-top">
                          <Badge variant={badgeVariant} className="text-[10px] uppercase font-mono">
                            {inc.mitigated ? 'QUARANTINED' : inc.status || 'AWAITING REVIEW'}
                          </Badge>
                        </td>

                        <td className="py-3 px-3 font-mono text-text-tertiary text-[11px] align-top whitespace-nowrap">
                          {formatTimeAgo(inc.timestamp)}
                        </td>

                        <td className="py-3 px-3 text-right font-mono align-top">
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            {canRespond && (
                              inc.mitigated ? (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => rollbackMutation.mutate(inc.id)}
                                  disabled={rollbackMutation.isPending}
                                  icon={<RotateCcw className="w-3.5 h-3.5" />}
                                >
                                  Rollback
                                </Button>
                              ) : (
                                <Button
                                  size="sm"
                                  variant="primary"
                                  onClick={() => setConfirmQuarantineIncident(inc)}
                                  disabled={mitigateMutation.isPending}
                                  icon={<Zap className="w-3.5 h-3.5" />}
                                >
                                  Quarantine
                                </Button>
                              )
                            )}

                            {canRespond && !inc.mitigated && statusLower !== 'resolved' && (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => statusMutation.mutate({ id: inc.id, status: 'Resolved' })}
                                disabled={statusMutation.isPending}
                                icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                              >
                                Resolve
                              </Button>
                            )}

                            {canRespond && !inc.mitigated && statusLower !== 'dismissed' && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => statusMutation.mutate({ id: inc.id, status: 'Dismissed' })}
                                disabled={statusMutation.isPending}
                                icon={<XCircle className="w-3.5 h-3.5" />}
                              >
                                Dismiss
                              </Button>
                            )}

                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setNoteIncident(inc)}
                              icon={<MessageSquarePlus className="w-3.5 h-3.5" />}
                            >
                              Notes
                            </Button>

                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => navigate(`/app/incidents/${inc.id}`)}
                              icon={<ArrowRight className="w-3.5 h-3.5" />}
                            >
                              Inspect
                            </Button>
                          </div>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Quarantine Confirmation Modal */}
      <Modal
        isOpen={Boolean(confirmQuarantineIncident)}
        onClose={() => setConfirmQuarantineIncident(null)}
        title={
          confirmQuarantineIncident
            ? `Confirm Containment — Incident #${confirmQuarantineIncident.id}`
            : 'Confirm Containment'
        }
        description="Human-in-the-loop safety check before applying host firewall isolation"
      >
        {confirmQuarantineIncident && (
          <div className="space-y-4 text-xs">
            <div className="p-3.5 rounded-xl bg-canvas-secondary border border-border-subtle space-y-1.5">
              <div className="flex justify-between gap-2">
                <span className="text-text-muted">Target Source IP:</span>
                <span className="font-mono font-semibold text-crimson-threat">
                  {confirmQuarantineIncident.source_ip || 'Unknown IP'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-text-muted">Detected Threat:</span>
                <span className="font-semibold text-text-primary">
                  {confirmQuarantineIncident.attack_type || 'Unknown'}
                </span>
              </div>
              <p className="text-text-secondary pt-1 leading-relaxed">
                <strong>What this does:</strong>{' '}
                {getRecommendation(confirmQuarantineIncident.attack_type)} Core gateway, loopback, and management
                interfaces are shielded by safety exclusions, and you can undo this action anytime using{' '}
                <strong>Rollback</strong>.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setConfirmQuarantineIncident(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                variant="primary"
                isLoading={mitigateMutation.isPending}
                onClick={() => {
                  const targetId = confirmQuarantineIncident.id
                  setConfirmQuarantineIncident(null)
                  mitigateMutation.mutate(targetId)
                }}
                icon={<Zap className="w-3.5 h-3.5" />}
              >
                Confirm Quarantine
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Analyst Investigation Notes Modal */}
      <Modal
        isOpen={Boolean(noteIncident)}
        onClose={() => {
          setNoteIncident(null)
          setNoteDraft('')
        }}
        title={noteIncident ? `Analyst Notes — Incident #${noteIncident.id}` : 'Analyst Notes'}
        description={noteIncident ? `${noteIncident.attack_type} from ${noteIncident.source_ip || 'Unknown IP'}` : ''}
      >
        <div className="space-y-4 text-xs">
          <div className="max-h-56 overflow-y-auto space-y-2 border border-border-subtle rounded-lg p-3 bg-canvas-primary">
            {selectedNotes.length === 0 ? (
              <p className="text-text-tertiary italic">No analyst investigation notes recorded yet.</p>
            ) : (
              selectedNotes.map((n) => (
                <div key={n.id} className="p-2.5 rounded-lg bg-canvas-elevated border border-border-subtle">
                  <div className="flex justify-between items-center text-[10px] font-mono text-text-tertiary mb-1">
                    <span className="text-aurora-cyan font-semibold">{n.author_email}</span>
                    <span>{n.created_at ? formatTimeAgo(n.created_at) : ''}</span>
                  </div>
                  <p className="text-text-primary leading-relaxed">{n.note}</p>
                </div>
              ))
            )}
          </div>

          {canRespond && noteIncident && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (noteDraft.trim()) {
                  addNoteMutation.mutate({ id: noteIncident.id, note: noteDraft.trim() })
                }
              }}
              className="space-y-2"
            >
              <textarea
                rows={3}
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                placeholder="Document triage evidence, containment rationale, or false-positive findings..."
                className="w-full rounded-lg bg-canvas-primary border border-border-default p-2.5 text-xs text-text-primary placeholder-text-tertiary focus:outline-none focus:border-aurora-cyan"
              />
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setNoteIncident(null)}
                >
                  Close
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  variant="primary"
                  disabled={!noteDraft.trim() || addNoteMutation.isPending}
                >
                  Save Note
                </Button>
              </div>
            </form>
          )}
        </div>
      </Modal>
    </div>
  )
}
export default ResponseCenterPage
