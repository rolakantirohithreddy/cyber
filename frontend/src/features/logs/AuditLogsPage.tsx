import React, { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ScrollText, RefreshCw, AlertCircle } from 'lucide-react'
import { getAuditLogsApi } from '@/services/api/system'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Skeleton } from '@/components/ui/Skeleton'
import { formatTimeAgo } from '@/utils/formatters'

const CATEGORIES = ['all', 'auth', 'incidents', 'mitigation', 'lab']

export const AuditLogsPage: React.FC = () => {
  const [category, setCategory] = useState('all')

  const { data: logs = [], isLoading, isError, error, refetch, isRefetching } = useQuery({
    queryKey: ['audit-logs', category],
    queryFn: () => getAuditLogsApi({ category, limit: 150 }),
    refetchInterval: 10000,
  })

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs uppercase tracking-widest text-aurora-cyan">
              Administration
            </span>
            <span className="text-text-tertiary">/</span>
            <span className="text-xs text-text-secondary">Security Audit Trail</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-text-primary font-display flex items-center gap-3 mt-1">
            <ScrollText className="w-6 h-6 text-aurora-cyan" />
            Audit Logs &amp; Security Events
          </h1>
          <p className="text-sm text-text-secondary mt-1">
            Immutable operational log of authentication, incident triage, firewall containment, and lab runs
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="bg-canvas-elevated border border-border-default rounded-lg px-3 py-1.5 text-xs font-mono text-text-primary"
          >
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                Category: {cat.toUpperCase()}
              </option>
            ))}
          </select>
          <Button
            size="sm"
            variant="outline"
            onClick={() => refetch()}
            disabled={isRefetching}
            icon={<RefreshCw className={`w-3.5 h-3.5 ${isRefetching ? 'animate-spin' : ''}`} />}
          >
            Refresh
          </Button>
        </div>
      </div>

      {isError && (
        <Card className="p-4 border border-crimson-threat/40 bg-crimson-threat/5 flex items-center justify-between">
          <span className="text-xs text-crimson-threat flex items-center gap-2">
            <AlertCircle className="w-4 h-4" />
            {(error as Error)?.message || 'Failed to fetch audit logs.'}
          </span>
          <Button size="sm" variant="outline" onClick={() => refetch()}>Retry</Button>
        </Card>
      )}

      <Card className="p-5">
        {isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead className="bg-canvas-elevated text-text-secondary border-b border-border-subtle">
                <tr>
                  <th className="py-2.5 px-3">Timestamp</th>
                  <th className="py-2.5 px-3">Category</th>
                  <th className="py-2.5 px-3">Action</th>
                  <th className="py-2.5 px-3">Actor</th>
                  <th className="py-2.5 px-3">Target &amp; Context</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle font-sans">
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-text-tertiary font-mono">
                      No audit log entries recorded for this filter.
                    </td>
                  </tr>
                ) : (
                  logs.map((entry) => (
                    <tr key={entry.id} className="hover:bg-canvas-hover/50">
                      <td className="py-2.5 px-3 font-mono text-[11px] text-text-tertiary whitespace-nowrap">
                        {entry.timestamp ? formatTimeAgo(entry.timestamp) : '—'}
                      </td>
                      <td className="py-2.5 px-3">
                        <Badge variant="outline" className="text-[10px] uppercase font-mono">
                          {entry.category}
                        </Badge>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-text-primary font-semibold">
                        {entry.action}
                      </td>
                      <td className="py-2.5 px-3 text-text-secondary font-mono">
                        {entry.actor_email || 'system'}
                        {entry.actor_role ? ` (${entry.actor_role})` : ''}
                      </td>
                      <td className="py-2.5 px-3 text-text-secondary font-mono text-[11px] max-w-md truncate">
                        {[entry.target_type, entry.target_id].filter(Boolean).join(': ') || '—'}
                        {entry.details ? ` · ${JSON.stringify(entry.details)}` : ''}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  )
}

export default AuditLogsPage
