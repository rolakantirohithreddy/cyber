import React, { useState } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ShieldCheck,
  ShieldAlert,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  MessageSquarePlus,
  ExternalLink,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { Input } from '@/components/ui/Input'
import {
  addIncidentNoteApi,
  getIncidentApi,
  listIncidentsApi,
  mitigateIncidentApi,
  rollbackMitigationApi,
  updateIncidentStatusApi,
} from '@/services/api/incidents'
import { getGlobalSettingsApi } from '@/services/api/system'
import { useAuthStore } from '@/stores/authStore'
import { useNotificationStore } from '@/stores/notificationStore'
import { formatRelativeTime } from '@/utils/formatters'
import { cn } from '@/utils/cn'

export const ResponseCenterPage: React.FC = () => {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { user } = useAuthStore()
  const addToast = useNotificationStore((s) => s.addToast)

  const preselectedId = searchParams.get('incident') ? Number(searchParams.get('incident')) : null
  const [selectedId, setSelectedId] = useState<number | null>(preselectedId)
  const [confirmContainOpen, setConfirmContainOpen] = useState(false)
  const [noteInput, setNoteInput] = useState('')

  const canRespond = (user?.role || '').toLowerCase() === 'admin' || (user?.role || '').toLowerCase() === 'analyst'

  const { data: incidents = [] } = useQuery({
    queryKey: ['incidents', 'response'],
    queryFn: () => listIncidentsApi({ limit: 40 }),
    refetchInterval: 10000,
  })

  const effectiveId = selectedId ?? incidents[0]?.id ?? null

  const { data: detail } = useQuery({
    queryKey: ['incident', effectiveId],
    queryFn: () => getIncidentApi(effectiveId!),
    enabled: Boolean(effectiveId),
  })

  const { data: globalSettings } = useQuery({
    queryKey: ['global-settings'],
    queryFn: getGlobalSettingsApi,
    enabled: (user?.role || '').toLowerCase() === 'admin',
    retry: false,
  })

  const mitigateMutation = useMutation({
    mutationFn: (id: number) =>
      mitigateIncidentApi(id, {
        approved_by: user?.email || 'analyst',
        force_simulation: globalSettings ? !globalSettings.host_mitigation_enabled : false,
      }),
    onSuccess: (res) => {
      setConfirmContainOpen(false)
      queryClient.invalidateQueries({ queryKey: ['incidents'] })
      queryClient.invalidateQueries({ queryKey: ['incident', effectiveId] })
      addToast({
        type: 'success',
        title: res.firewall_rule_applied ? 'Host Firewall Containment Applied' : 'Simulated Containment Recorded',
        message: res.message,
      })
    },
    onError: (err: any) => {
      addToast({
        type: 'danger',
        title: 'Containment Failed',
        message: err?.response?.data?.detail || 'Safety validation prevented or failed mitigation.',
      })
    },
  })

  const rollbackMutation = useMutation({
    mutationFn: (id: number) => rollbackMitigationApi(id),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['incidents'] })
      queryClient.invalidateQueries({ queryKey: ['incident', effectiveId] })
      addToast({ type: 'info', title: 'Mitigation Rolled Back', message: res.message })
    },
  })

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: string }) =>
      updateIncidentStatusApi(id, { status }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['incidents'] })
      queryClient.invalidateQueries({ queryKey: ['incident', effectiveId] })
      addToast({ type: 'success', title: 'Status Updated', message: 'Incident workflow state saved.' })
    },
  })

  const noteMutation = useMutation({
    mutationFn: ({ id, note }: { id: number; note: string }) => addIncidentNoteApi(id, note),
    onSuccess: () => {
      setNoteInput('')
      queryClient.invalidateQueries({ queryKey: ['incident', effectiveId] })
      addToast({ type: 'success', title: 'Note Added', message: 'Recorded audit note on incident.' })
    },
  })

  const targetHostBlocked = detail?.source_ip || ''
  const isProtectedSelfOrGateway =
    targetHostBlocked.startsWith('127.0.0.1') && detail?.mitigation_plan?.target?.includes('127.0.0.1')

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Incident Action Selector */}
      <Card className="lg:col-span-4">
        <CardHeader>
          <CardTitle>Active Response Queue</CardTitle>
          <Badge variant="violet">{incidents.length}</Badge>
        </CardHeader>
        <CardContent className="p-4 space-y-2 max-h-[640px] overflow-y-auto">
          {incidents.map((inc) => (
            <button
              key={inc.id}
              type="button"
              onClick={() => setSelectedId(inc.id)}
              className={cn(
                'w-full p-3.5 rounded-2xl border text-left transition-all space-y-1',
                inc.id === effectiveId
                  ? 'bg-prism-violet/10 border-prism-violet'
                  : 'bg-canvas-secondary/60 border-border-subtle hover:bg-canvas-secondary'
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-xs sm:text-sm font-bold text-text-primary truncate">
                  #{inc.id} {inc.attack_type}
                </span>
                <Badge variant={inc.mitigated ? 'emerald' : 'severity'} severity={inc.risk_label}>
                  {inc.mitigated ? 'Mitigated' : inc.risk_label}
                </Badge>
              </div>
              <div className="flex justify-between text-[11px] text-text-secondary">
                <span className="font-mono truncate">{inc.source_ip}</span>
                <span>{formatRelativeTime(inc.timestamp)}</span>
              </div>
            </button>
          ))}
        </CardContent>
      </Card>

      {/* Right Containment & Playbook Panel */}
      <div className="lg:col-span-8 space-y-6">
        {!detail ? (
          <Card className="p-10 text-center text-sm text-text-secondary">
            Select an incident from the queue to review response actions.
          </Card>
        ) : (
          <>
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>
                    Response Playbook — Incident #{detail.id}
                  </CardTitle>
                  <p className="text-xs text-text-secondary mt-0.5">
                    Target: <span className="font-mono">{detail.source_ip}</span> • Status:{' '}
                    <strong>{detail.status}</strong>
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <Badge variant={globalSettings?.host_mitigation_enabled ? 'warning' : 'emerald'}>
                    {globalSettings?.host_mitigation_enabled
                      ? 'Host Firewall Live'
                      : 'Safe Simulation / Guarded'}
                  </Badge>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => navigate(`/app/incidents/${detail.id}`)}
                    rightIcon={<ExternalLink className="w-3.5 h-3.5" />}
                  >
                    Full Investigation
                  </Button>
                </div>
              </CardHeader>

              <CardContent className="space-y-5">
                {/* Validation Guard & Plan */}
                <div className="p-4 rounded-2xl bg-canvas-secondary border border-border-subtle space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-violet-intelligence">
                      Proposed Containment Plan
                    </span>
                    {detail.validation && (
                      <Badge variant={detail.validation.approved ? 'emerald' : 'danger'}>
                        {detail.validation.approved
                          ? 'Validation Guard Approved'
                          : 'Validation Guard Flagged'}
                      </Badge>
                    )}
                  </div>

                  <p className="text-sm font-semibold text-text-primary">
                    {detail.mitigation_plan?.action || 'Rate-limit or isolate suspicious device traffic'}
                  </p>
                  {detail.mitigation_plan?.firewall_command && (
                    <pre className="p-3 rounded-xl bg-[#191923] text-[#D6D4EC] font-mono text-xs overflow-x-auto">
                      {detail.mitigation_plan.firewall_command}
                    </pre>
                  )}
                  {detail.validation?.notes && (
                    <p className="text-xs text-text-secondary">
                      Safety Note: {detail.validation.notes}
                    </p>
                  )}
                </div>

                {/* Primary Mitigation / Rollback Buttons */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap gap-2.5">
                    {!detail.mitigated ? (
                      <Button
                        variant="primary"
                        disabled={!canRespond}
                        onClick={() => setConfirmContainOpen(true)}
                        leftIcon={<ShieldCheck className="w-4 h-4" />}
                      >
                        Approve &amp; Mitigate Threat
                      </Button>
                    ) : (
                      <Button
                        variant="danger"
                        disabled={!canRespond}
                        isLoading={rollbackMutation.isPending}
                        onClick={() => rollbackMutation.mutate(detail.id)}
                        leftIcon={<RotateCcw className="w-4 h-4" />}
                      >
                        Rollback Containment
                      </Button>
                    )}

                    <Button
                      variant="secondary"
                      disabled={!canRespond || statusMutation.isPending}
                      onClick={() => statusMutation.mutate({ id: detail.id, status: 'Investigating' })}
                    >
                      Mark Investigating
                    </Button>
                    <Button
                      variant="mint"
                      disabled={!canRespond || statusMutation.isPending}
                      onClick={() => statusMutation.mutate({ id: detail.id, status: 'Resolved' })}
                      leftIcon={<CheckCircle2 className="w-4 h-4" />}
                    >
                      Resolve
                    </Button>
                  </div>

                  {!canRespond && (
                    <span className="text-xs text-amber-warning font-medium">
                      Viewer role is read-only. Sign in as Analyst or Admin to execute actions.
                    </span>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Analyst Notes */}
            <Card>
              <CardHeader>
                <CardTitle>Analyst Audit Notes ({detail.notes?.length || 0})</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {canRespond && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault()
                      if (!noteInput.trim()) return
                      noteMutation.mutate({ id: detail.id, note: noteInput.trim() })
                    }}
                    className="flex flex-col sm:flex-row gap-2.5"
                  >
                    <div className="flex-1">
                      <Input
                        placeholder="Add remediation note or verification outcome..."
                        value={noteInput}
                        onChange={(e) => setNoteInput(e.target.value)}
                      />
                    </div>
                    <Button
                      type="submit"
                      variant="primary"
                      isLoading={noteMutation.isPending}
                      leftIcon={<MessageSquarePlus className="w-4 h-4" />}
                    >
                      Save Note
                    </Button>
                  </form>
                )}

                <div className="space-y-2">
                  {(detail.notes || []).map((n) => (
                    <div
                      key={n.id}
                      className="p-3.5 rounded-2xl bg-canvas-secondary border border-border-subtle text-xs space-y-1"
                    >
                      <div className="flex justify-between text-text-muted">
                        <span className="font-semibold text-text-primary">{n.author_email}</span>
                        <span>{formatRelativeTime(n.created_at)}</span>
                      </div>
                      <p className="text-text-secondary">{n.note}</p>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </>
        )}
      </div>

      {/* Explicit Confirmation Modal Before Host Containment */}
      <Modal
        isOpen={confirmContainOpen}
        onClose={() => setConfirmContainOpen(false)}
        title="Confirm Containment Action"
        description="Review target safety details before executing containment."
        size="sm"
      >
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-prism-peach/20 border border-prism-peach/50 text-xs sm:text-sm text-text-primary flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-amber-warning shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Target: {detail?.source_ip}</p>
              <p className="text-text-secondary mt-1">
                {isProtectedSelfOrGateway
                  ? 'Loopback lab endpoint detected. KRONOS will record audited containment safely without severing localhost development traffic.'
                  : 'Applying containment creates an audited record and reversible firewall action when host firewall control is enabled.'}
              </p>
            </div>
          </div>

          <div className="flex justify-end gap-2.5">
            <Button variant="ghost" onClick={() => setConfirmContainOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              isLoading={mitigateMutation.isPending}
              onClick={() => detail && mitigateMutation.mutate(detail.id)}
            >
              Confirm Containment
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
export default ResponseCenterPage
