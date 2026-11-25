import React from 'react'
import { useNavigate } from 'react-router-dom'
import { ShieldAlert, ArrowUpRight, CheckCircle2, Clock } from 'lucide-react'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { formatRelativeTime, formatPercent } from '@/utils/formatters'
import type { IncidentSummary } from '@/services/api/types'

interface IncidentFeedWidgetProps {
  incidents: IncidentSummary[]
  isLoading?: boolean
}

export const IncidentFeedWidget: React.FC<IncidentFeedWidgetProps> = ({
  incidents,
  isLoading = false,
}) => {
  const navigate = useNavigate()

  return (
    <Card className="h-full flex flex-col">
      <CardHeader>
        <CardTitle>
          <ShieldAlert className="w-4 h-4 text-crimson-threat" />
          <span>Live Incident Feed</span>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-crimson-threat/10 text-crimson-threat border border-crimson-threat/20 font-bold">
            {incidents.length} EVENTS
          </span>
        </CardTitle>
        <button
          onClick={() => navigate('/app/incidents')}
          className="text-xs font-mono text-cyan-electric hover:underline flex items-center gap-1"
        >
          <span>All Incidents</span>
          <ArrowUpRight className="w-3.5 h-3.5" />
        </button>
      </CardHeader>

      <CardContent className="flex-1 overflow-y-auto p-0 divide-y divide-border-subtle/50">
        {isLoading ? (
          <div className="p-8 text-center text-xs font-mono text-text-muted animate-pulse">
            Querying active incident registry...
          </div>
        ) : incidents.length === 0 ? (
          <div className="p-8 text-center text-xs font-mono text-text-muted">
            <CheckCircle2 className="w-8 h-8 text-emerald-signal mx-auto mb-2 opacity-80" />
            <p className="text-text-primary font-semibold">Zero Active Incidents</p>
            <p className="text-[11px] text-text-muted mt-1">
              Network traffic is clean or monitoring is paused.
            </p>
          </div>
        ) : (
          incidents.slice(0, 7).map((inc) => (
            <div
              key={inc.id}
              onClick={() => navigate(`/app/incidents/${inc.id}`)}
              className="p-3.5 hover:bg-canvas-elevated cursor-pointer transition-colors flex items-center justify-between gap-3 group"
            >
              <div className="flex items-center gap-3 truncate">
                <Badge variant="severity" severity={inc.risk_label} dot={true} />
                <div className="truncate">
                  <div className="text-xs font-semibold text-text-primary group-hover:text-cyan-electric transition-colors truncate">
                    {inc.attack_type}
                  </div>
                  <div className="text-[11px] font-mono text-text-muted flex items-center gap-2 mt-0.5">
                    <span>IP: {inc.source_ip}</span>
                    <span>·</span>
                    <span className="text-cyan-electric/80 font-semibold">
                      {formatPercent(inc.confidence)} Conf
                    </span>
                  </div>
                </div>
              </div>

              <div className="text-right shrink-0 flex flex-col items-end gap-1">
                <div className="flex items-center gap-1 text-[10px] font-mono text-text-muted">
                  <Clock className="w-3 h-3" />
                  <span>{formatRelativeTime(inc.timestamp)}</span>
                </div>
                {inc.mitigated ? (
                  <span className="text-[9px] font-mono uppercase text-emerald-signal bg-emerald-signal/10 px-1.5 py-0.2 rounded border border-emerald-signal/25">
                    Mitigated
                  </span>
                ) : (
                  <span className="text-[9px] font-mono uppercase text-amber-warning bg-amber-warning/10 px-1.5 py-0.2 rounded border border-amber-warning/25">
                    Awaiting
                  </span>
                )}
              </div>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  )
}
