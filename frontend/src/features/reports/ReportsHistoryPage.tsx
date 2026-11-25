import React, { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { FileText, ShieldCheck, Bot, ScrollText, Bell, ExternalLink } from 'lucide-react'
import { ReportsPage } from './ReportsPage'
import { AuditLogsPage } from '@/features/logs/AuditLogsPage'
import { NotificationsPage } from '@/features/notifications/NotificationsPage'
import { listIncidentsApi, getIncidentTracesApi } from '@/services/api/incidents'
import { Card } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { PageIntroBanner } from '@/components/ui/GlossaryTerm'
import { formatTimeAgo } from '@/utils/formatters'
import { cn } from '@/utils/cn'

type HistoryTab = 'reports' | 'mitigations' | 'agents' | 'logs' | 'notifications'

export const ReportsHistoryPage: React.FC<{ initialTab?: HistoryTab }> = ({ initialTab = 'reports' }) => {
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const urlTab = searchParams.get('tab') as HistoryTab | null
  const [activeTab, setActiveTab] = useState<HistoryTab>(
    urlTab && ['reports', 'mitigations', 'agents', 'logs', 'notifications'].includes(urlTab) ? urlTab : initialTab
  )

  useEffect(() => {
    if (urlTab && ['reports', 'mitigations', 'agents', 'logs', 'notifications'].includes(urlTab)) {
      setActiveTab(urlTab)
    } else {
      setActiveTab(initialTab)
    }
  }, [urlTab, initialTab])

  const switchTab = (tab: HistoryTab) => {
    setActiveTab(tab)
    setSearchParams(tab === 'reports' ? {} : { tab })
  }

  const { data: incidents = [] } = useQuery({
    queryKey: ['incidents', 'history-tab'],
    queryFn: () => listIncidentsApi({ limit: 50 }),
    enabled: activeTab === 'mitigations' || activeTab === 'agents',
  })

  const latestIncidentId = incidents[0]?.id
  const { data: recentTraces = [] } = useQuery({
    queryKey: ['recent-traces', latestIncidentId],
    queryFn: () => getIncidentTracesApi(latestIncidentId!),
    enabled: activeTab === 'agents' && Boolean(latestIncidentId),
  })

  const mitigatedRows = incidents.filter(
    (inc) => inc.mitigated || ['Resolved', 'Investigating', 'Dismissed'].includes(inc.status || '')
  )

  const tabs: Array<{ id: HistoryTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'reports', label: 'PDF Reports & Incidents', icon: FileText },
    { id: 'mitigations', label: 'Mitigation History', icon: ShieldCheck },
    { id: 'agents', label: 'Agent Runs', icon: Bot },
    { id: 'logs', label: 'System & Audit Logs', icon: ScrollText },
    { id: 'notifications', label: 'Alert History', icon: Bell },
  ]

  return (
    <div className="space-y-5 max-w-[1720px] mx-auto">
      <PageIntroBanner
        title="Reports & History"
        dataKind="historical"
        safetyNote="Read-only historical archive & exportable records"
        description="Download formatted PDF reports, review past threat detections and response history, inspect recorded AI reasoning steps, and view system audit logs."
      />

      <div className="flex flex-wrap gap-2 border-b border-border-subtle pb-3" role="tablist" aria-label="Reports and history sections">
        {tabs.map((tab) => {
          const Icon = tab.icon
          const active = activeTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => switchTab(tab.id)}
              className={cn(
                'inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium border transition-colors',
                active
                  ? 'bg-violet-intelligence/12 border-violet-intelligence text-violet-intelligence font-semibold'
                  : 'bg-canvas-primary border-border-subtle text-text-secondary hover:text-text-primary'
              )}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          )
        })}
      </div>

      {activeTab === 'reports' && <ReportsPage />}
      {activeTab === 'logs' && <AuditLogsPage />}
      {activeTab === 'notifications' && <NotificationsPage />}

      {activeTab === 'mitigations' && (
        <Card className="p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-border-subtle pb-3">
            <div>
              <h2 className="font-display text-base font-semibold text-text-primary">
                Containment &amp; Triage History
              </h2>
              <p className="text-xs text-text-secondary">
                Incidents where analysts took containment action or updated triage status
              </p>
            </div>
            <Badge variant="emerald">{mitigatedRows.length} Records</Badge>
          </div>
          {mitigatedRows.length === 0 ? (
            <p className="text-sm text-text-secondary py-6 text-center">
              No containment or triage actions recorded yet. Open Response Center to review active incidents.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border-subtle text-text-muted">
                    <th className="py-2 pr-3">Incident</th>
                    <th className="py-2 pr-3">Threat</th>
                    <th className="py-2 pr-3">Source Address</th>
                    <th className="py-2 pr-3">Triage Status</th>
                    <th className="py-2 pr-3">Firewall State</th>
                    <th className="py-2">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle/50">
                  {mitigatedRows.map((inc) => (
                    <tr key={inc.id}>
                      <td className="py-2.5 pr-3 font-mono font-semibold text-text-primary">#{inc.id}</td>
                      <td className="py-2.5 pr-3 text-text-primary">{inc.attack_type}</td>
                      <td className="py-2.5 pr-3 font-mono text-text-secondary">{inc.source_ip || 'Unknown'}</td>
                      <td className="py-2.5 pr-3">
                        <Badge variant="neutral">{inc.status || 'Awaiting Review'}</Badge>
                      </td>
                      <td className="py-2.5 pr-3">
                        <Badge variant={inc.mitigated ? 'emerald' : 'neutral'}>
                          {inc.mitigated ? 'Contained' : 'Not Isolated'}
                        </Badge>
                      </td>
                      <td className="py-2.5">
                        <button
                          type="button"
                          onClick={() => navigate(`/app/incidents/${inc.id}`)}
                          className="inline-flex items-center gap-1 text-violet-intelligence hover:underline font-medium"
                        >
                          <span>Inspect</span>
                          <ExternalLink className="w-3 h-3" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {activeTab === 'agents' && (
        <Card className="p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-border-subtle pb-3">
            <div>
              <h2 className="font-display text-base font-semibold text-text-primary">
                Recent Agent Execution History
              </h2>
              <p className="text-xs text-text-secondary">
                Latest 6-step reasoning trace recorded by KRONOS{latestIncidentId ? ` (Incident #${latestIncidentId})` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/app/ai?tab=agents')}
              className="text-xs font-medium text-violet-intelligence hover:underline"
            >
              Open Full Agent Inspector &rarr;
            </button>
          </div>
          {recentTraces.length === 0 ? (
            <p className="text-sm text-text-secondary py-6 text-center">
              No agent traces recorded yet. Traces are created automatically whenever a threat is analyzed.
            </p>
          ) : (
            <div className="space-y-2.5">
              {recentTraces.map((tr) => (
                <div
                  key={tr.id}
                  className="p-3.5 rounded-xl bg-canvas-secondary border border-border-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-text-primary">{tr.agent_name}</span>
                      <Badge variant={tr.status === 'success' || tr.status === 'completed' ? 'emerald' : 'amber'}>
                        {tr.status}
                      </Badge>
                    </div>
                    <p className="text-xs text-text-secondary mt-1">{tr.output_summary || tr.input_summary || 'Completed step'}</p>
                  </div>
                  <div className="text-xs font-mono text-text-muted shrink-0">
                    {tr.latency_ms.toFixed(1)} ms · {formatTimeAgo(tr.created_at || tr.timestamp)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  )
}

export default ReportsHistoryPage
