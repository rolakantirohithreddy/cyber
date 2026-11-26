import React, { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { BookOpen, Search, ShieldCheck } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Input } from '@/components/ui/Input'
import { Skeleton } from '@/components/ui/Skeleton'
import { getThreatKnowledgeApi } from '@/services/api/system'

export const ThreatKnowledgePage: React.FC = () => {
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState<string>('')

  const { data, isLoading, isError } = useQuery({
    queryKey: ['threat-knowledge', category],
    queryFn: () => getThreatKnowledgeApi(category || undefined),
    staleTime: 60000,
  })

  const entries = (data?.entries || []).filter((e) => {
    if (!search.trim()) return true
    const q = search.toLowerCase()
    return (
      e.attack_type.toLowerCase().includes(q) ||
      (e.description || '').toLowerCase().includes(q) ||
      (e.mitre_technique || '').toLowerCase().includes(q) ||
      (e.technique_name || '').toLowerCase().includes(q)
    )
  })

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="w-full sm:w-80">
          <Input
            placeholder="Search attack type, MITRE ID or description..."
            leftIcon={<Search className="w-4 h-4" />}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          aria-label="Filter threat category"
          className="px-3.5 py-2.5 rounded-xl border border-border-subtle bg-canvas-primary text-xs sm:text-sm text-text-primary"
        >
          <option value="">All Categories ({data?.total || 0})</option>
          {(data?.categories || []).map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Skeleton className="h-44" />
          <Skeleton className="h-44" />
        </div>
      ) : isError ? (
        <Card className="p-8 text-center text-sm text-crimson-threat">
          Unable to load Threat Knowledge Base entries.
        </Card>
      ) : entries.length === 0 ? (
        <Card className="p-8 text-center text-sm text-text-secondary">
          No threat knowledge articles matched your search.
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {entries.map((item) => (
            <Card key={item.attack_type}>
              <CardHeader>
                <div className="flex items-center gap-2 min-w-0">
                  <BookOpen className="w-4 h-4 text-violet-intelligence shrink-0" />
                  <CardTitle className="truncate">{item.attack_type}</CardTitle>
                </div>
                {item.mitre_technique && (
                  <Badge variant="violet">{item.mitre_technique}</Badge>
                )}
              </CardHeader>
              <CardContent className="space-y-3 text-xs sm:text-sm">
                {item.technique_name && (
                  <p className="font-semibold text-text-primary">{item.technique_name}</p>
                )}
                {item.description && (
                  <p className="text-text-secondary leading-relaxed">{item.description}</p>
                )}
                {item.recommended_mitigation && (
                  <div className="p-3 rounded-2xl bg-prism-mint/14 border border-prism-mint/30 space-y-1">
                    <p className="text-xs font-bold text-emerald-signal flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Recommended Defense
                    </p>
                    <p className="text-xs text-text-primary leading-relaxed">
                      {item.recommended_mitigation}
                    </p>
                  </div>
                )}
                <div className="flex flex-wrap gap-2 text-[11px] text-text-muted pt-1">
                  {item.nist_reference && (
                    <span className="px-2.5 py-0.5 rounded-full bg-canvas-secondary border border-border-subtle">
                      NIST: {item.nist_reference}
                    </span>
                  )}
                  {item.cisa_reference && (
                    <span className="px-2.5 py-0.5 rounded-full bg-canvas-secondary border border-border-subtle">
                      CISA: {item.cisa_reference}
                    </span>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
export default ThreatKnowledgePage
