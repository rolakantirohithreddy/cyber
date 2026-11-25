import React, { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  AlertTriangle,
  BookOpen,
  ChevronRight,
  Database,
  ExternalLink,
  RefreshCw,
  Search,
  Shield,
} from 'lucide-react'
import { getThreatKnowledgeApi, type ThreatKnowledgeEntry } from '@/services/api/system'
import { Card } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { Skeleton } from '@/components/ui/Skeleton'

export const ThreatKnowledgePage: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedCategory, setSelectedCategory] = useState<string>('all')
  const [selectedEntry, setSelectedEntry] = useState<ThreatKnowledgeEntry | null>(null)

  const {
    data,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['threat-knowledge'],
    queryFn: () => getThreatKnowledgeApi(),
  })

  const entries = data?.entries || []
  const categories = data?.categories || []

  const filtered = useMemo(() => {
    const q = searchTerm.toLowerCase().trim()
    return entries.filter((item) => {
      const matchesCat =
        selectedCategory === 'all' ||
        (item.category || '').toLowerCase() === selectedCategory.toLowerCase()
      if (!q) return matchesCat
      return (
        matchesCat &&
        (item.attack_type.toLowerCase().includes(q) ||
          (item.mitre_technique || '').toLowerCase().includes(q) ||
          (item.technique_name || '').toLowerCase().includes(q) ||
          (item.description || '').toLowerCase().includes(q) ||
          (item.recommended_mitigation || '').toLowerCase().includes(q))
      )
    })
  }, [entries, searchTerm, selectedCategory])

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs uppercase tracking-widest text-cyan-electric">
              Intelligence
            </span>
            <span className="text-text-muted">/</span>
            <span className="text-xs text-text-secondary">RAG Knowledge Corpus</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-text-primary font-display flex items-center gap-3">
            <BookOpen className="w-6 h-6 text-violet-intelligence" />
            Threat Intelligence &amp; MITRE ATT&amp;CK Repository
          </h1>
          <p className="text-sm text-text-secondary mt-1">
            Verified local threat knowledge base mapping all deployed IoT attack classes to MITRE ATT&amp;CK, NIST SP 800, and CISA guidance
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-canvas-secondary border border-border-subtle text-xs font-mono">
            <Database className="w-3.5 h-3.5 text-emerald-signal" />
            <span className="text-text-muted">Indexed Signatures:</span>
            <span className="text-text-primary font-semibold">{entries.length}</span>
          </div>
          <Button size="sm" variant="ghost" onClick={() => refetch()}>
            <RefreshCw className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      {/* Search & Category Controls */}
      <Card className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search attack type, MITRE ID (T1498), NIST, or mitigation..."
            className="w-full pl-9 pr-3 py-2 bg-canvas-secondary border border-border-subtle rounded-lg text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-cyan-electric font-mono"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-mono border transition-colors ${
              selectedCategory === 'all'
                ? 'bg-cyan-electric/15 border-cyan-electric text-cyan-electric font-semibold'
                : 'bg-canvas-secondary border-border-subtle text-text-secondary hover:text-text-primary'
            }`}
          >
            All ({entries.length})
          </button>
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono border transition-colors ${
                selectedCategory === cat
                  ? 'bg-cyan-electric/15 border-cyan-electric text-cyan-electric font-semibold'
                  : 'bg-canvas-secondary border-border-subtle text-text-secondary hover:text-text-primary'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </Card>

      {isError && (
        <Card className="p-4 border-crimson-threat/40 bg-crimson-threat/10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs text-crimson-threat">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{(error as Error)?.message || 'Failed to load threat knowledge corpus.'}</span>
          </div>
          <Button size="sm" variant="secondary" onClick={() => refetch()}>
            Retry
          </Button>
        </Card>
      )}

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <Skeleton key={n} className="h-48 w-full rounded-xl" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <Card className="p-10 text-center text-text-muted font-mono text-xs">
          No knowledge entries match your filter.
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((item) => (
            <Card
              key={item.attack_type}
              onClick={() => setSelectedEntry(item)}
              className="p-5 flex flex-col justify-between gap-4 cursor-pointer hover:border-cyan-electric/50 transition-all group"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="info" className="font-mono text-[10px]">
                    {item.mitre_technique || 'MITRE ATT&CK'}
                  </Badge>
                  <Badge variant="neutral" className="font-mono text-[10px]">
                    {item.category || 'Threat'}
                  </Badge>
                </div>

                <div>
                  <h3 className="font-mono font-bold text-sm text-text-primary group-hover:text-cyan-electric transition-colors">
                    {item.attack_type}
                  </h3>
                  {item.technique_name && (
                    <p className="text-xs text-violet-intelligence font-medium mt-0.5">
                      {item.technique_name}
                    </p>
                  )}
                </div>

                <p className="text-xs text-text-secondary line-clamp-3 leading-relaxed">
                  {item.description}
                </p>
              </div>

              <div className="pt-3 border-t border-border-subtle flex items-center justify-between text-[11px] font-mono text-text-muted">
                <span className="truncate max-w-[200px]">{item.nist_reference || 'NIST SP 800'}</span>
                <span className="text-cyan-electric inline-flex items-center gap-1 shrink-0">
                  Details <ChevronRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Detail Modal */}
      <Modal
        isOpen={!!selectedEntry}
        onClose={() => setSelectedEntry(null)}
        title={selectedEntry ? `${selectedEntry.attack_type} — ${selectedEntry.mitre_technique || ''}` : ''}
        description={selectedEntry?.technique_name || selectedEntry?.category || ''}
      >
        {selectedEntry && (
          <div className="space-y-4 text-xs">
            <div>
              <span className="font-mono text-[10px] uppercase tracking-wider text-text-muted block mb-1">
                Threat Behavior
              </span>
              <p className="text-text-primary leading-relaxed">{selectedEntry.description}</p>
            </div>

            {selectedEntry.typical_impact && (
              <div className="p-3 rounded-lg bg-amber-warning/10 border border-amber-warning/30">
                <span className="font-mono text-[10px] uppercase tracking-wider text-amber-warning block mb-1">
                  Typical IoT Impact
                </span>
                <p className="text-text-primary leading-relaxed">{selectedEntry.typical_impact}</p>
              </div>
            )}

            {selectedEntry.recommended_mitigation && (
              <div className="p-3 rounded-lg bg-emerald-signal/10 border border-emerald-signal/30">
                <span className="font-mono text-[10px] uppercase tracking-wider text-emerald-signal flex items-center gap-1.5 mb-1">
                  <Shield className="w-3.5 h-3.5" /> Recommended Containment &amp; Mitigation
                </span>
                <p className="text-text-primary leading-relaxed">{selectedEntry.recommended_mitigation}</p>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono text-[11px]">
              <div className="p-2.5 rounded bg-canvas-secondary border border-border-subtle">
                <span className="text-text-muted block mb-0.5">NIST Reference</span>
                <span className="text-text-primary">{selectedEntry.nist_reference || 'N/A'}</span>
              </div>
              <div className="p-2.5 rounded bg-canvas-secondary border border-border-subtle">
                <span className="text-text-muted block mb-0.5">CISA Guidance</span>
                <span className="text-text-primary">{selectedEntry.cisa_reference || 'N/A'}</span>
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-border-subtle">
              {selectedEntry.source_url ? (
                <a
                  href={selectedEntry.source_url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-cyan-electric hover:underline font-mono inline-flex items-center gap-1"
                >
                  MITRE / CISA Reference <ExternalLink className="w-3.5 h-3.5" />
                </a>
              ) : (
                <span />
              )}
              <Button variant="secondary" onClick={() => setSelectedEntry(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
export default ThreatKnowledgePage
