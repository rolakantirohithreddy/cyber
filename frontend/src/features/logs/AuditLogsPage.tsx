import React, { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ShieldCheck, Search } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Input } from '@/components/ui/Input'
import { Skeleton } from '@/components/ui/Skeleton'
import { getAuditLogsApi } from '@/services/api/system'
import { formatTimestamp } from '@/utils/formatters'

const CATEGORIES = ['', 'auth', 'incident', 'mitigation', 'lab', 'monitoring', 'system']

export const AuditLogsPage: React.FC = () => {
  const [category, setCategory] = useState('')
  const [search, setSearch] = useState('')

  const { data: logs = [], isLoading } = useQuery({
    queryKey: ['audit-logs', category],
    queryFn: () => getAuditLogsApi({ category: category || undefined, limit: 150 }),
    refetchInterval: 20000,
  })

  const filtered = logs.filter((row) => {
    if (!search.trim()) return true
    const q = search.toLowerCase()
    return (
      row.action.toLowerCase().includes(q) ||
      (row.actor_email || '').toLowerCase().includes(q) ||
      (row.target_id || '').toLowerCase().includes(q) ||
      row.category.toLowerCase().includes(q)
    )
  })

  return (
    <Card>
      <CardHeader className="flex-wrap">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="w-5 h-5 text-violet-intelligence" />
          <CardTitle>System &amp; Security Audit Trail ({filtered.length})</CardTitle>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="w-60">
            <Input
              placeholder="Search actor, action or target..."
              leftIcon={<Search className="w-4 h-4" />}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            aria-label="Filter audit log category"
            className="px-3.5 py-2.5 rounded-xl border border-border-subtle bg-canvas-secondary text-xs sm:text-sm text-text-primary capitalize"
          >
            {CATEGORIES.map((c) => (
              <option key={c || 'all'} value={c}>
                {c ? c : 'All Categories'}
              </option>
            ))}
          </select>
        </div>
      </CardHeader>

      <CardContent className="p-0 overflow-x-auto">
        {isLoading ? (
          <div className="p-5 space-y-2.5">
            <Skeleton className="h-9" />
            <Skeleton className="h-9" />
          </div>
        ) : filtered.length === 0 ? (
          <p className="p-8 text-center text-sm text-text-secondary">
            No audit records match your filter.
          </p>
        ) : (
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-border-subtle text-[11px] font-bold uppercase tracking-wider text-text-secondary">
                <th className="py-3 px-5">Action</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Actor</th>
                <th className="py-3 px-4">Target</th>
                <th className="py-3 px-5 text-right">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {filtered.map((row) => (
                <tr key={row.id} className="hover:bg-canvas-secondary/60">
                  <td className="py-3 px-5 font-mono font-semibold text-text-primary">{row.action}</td>
                  <td className="py-3 px-4">
                    <Badge variant="violet">{row.category}</Badge>
                  </td>
                  <td className="py-3 px-4 text-text-secondary">
                    {row.actor_email || 'System'}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-text-secondary">
                    {row.target_id || row.target_type || '—'}
                  </td>
                  <td className="py-3 px-5 text-right text-xs text-text-muted whitespace-nowrap">
                    {formatTimestamp(row.timestamp)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </CardContent>
    </Card>
  )
}
export default AuditLogsPage
