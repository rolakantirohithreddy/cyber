import React, { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  AlertTriangle,
  Cpu,
  Database,
  Layers,
  RefreshCw,
  Search,
  ShieldAlert,
  Sliders,
} from 'lucide-react'
import { getModelInfoApi, getSystemReadinessApi } from '@/services/api/system'
import { Card } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Skeleton } from '@/components/ui/Skeleton'

export const ModelIntelligencePage: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<string>('all')

  const {
    data: modelInfo,
    isLoading: isLoadingModel,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['model-info'],
    queryFn: getModelInfoApi,
  })

  const { data: readiness } = useQuery({
    queryKey: ['system-readiness'],
    queryFn: getSystemReadinessApi,
  })

  const featureSchema = modelInfo?.feature_schema || []

  const categories = useMemo(() => {
    const set = new Set(featureSchema.map((f) => f.category))
    return Array.from(set).sort()
  }, [featureSchema])

  const filteredFeatures = useMemo(() => {
    return featureSchema.filter((f) => {
      const q = searchTerm.toLowerCase()
      const matchesSearch =
        f.name.toLowerCase().includes(q) || f.description.toLowerCase().includes(q)
      const matchesCat =
        categoryFilter === 'all' || f.category.toLowerCase() === categoryFilter.toLowerCase()
      return matchesSearch && matchesCat
    })
  }, [featureSchema, searchTerm, categoryFilter])

  const stage1Hp = (modelInfo?.stage1_hyperparams || {}) as Record<string, any>
  const stage2Hp = (modelInfo?.stage2_hyperparams || {}) as Record<string, any>

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs uppercase tracking-widest text-cyan-electric">
              Intelligence
            </span>
            <span className="text-text-muted">/</span>
            <span className="text-xs text-text-secondary">Two-Stage XGBoost Architecture</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-text-primary font-display flex items-center gap-3">
            <Cpu className="w-6 h-6 text-cyan-electric" />
            Model Architecture &amp; CICIoT2023 Feature Schema
          </h1>
          <p className="text-sm text-text-secondary mt-1">
            Live inspection of deployed two-stage XGBoost artifacts, hyperparameters, classes, and TreeSHAP baseline statistics
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-canvas-secondary border border-border-subtle text-xs font-mono">
            <Database className="w-3.5 h-3.5 text-cyan-electric" />
            <span className="text-text-muted">Dataset:</span>
            <span className="text-text-primary font-semibold">{modelInfo?.dataset || 'CICIoT2023'}</span>
          </div>
          <Button size="sm" variant="ghost" onClick={() => refetch()} className="gap-1.5">
            <RefreshCw className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      {isError && (
        <Card className="p-4 border-crimson-threat/40 bg-crimson-threat/10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs text-crimson-threat">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{(error as Error)?.message || 'Unable to fetch deployed model metadata.'}</span>
          </div>
          <Button size="sm" variant="secondary" onClick={() => refetch()}>
            Retry
          </Button>
        </Card>
      )}

      {/* Two-Stage Architecture Cards */}
      <Card className="p-6 space-y-6">
        <div className="flex items-center justify-between border-b border-border-subtle pb-3">
          <div>
            <h2 className="text-sm font-semibold text-text-primary flex items-center gap-2">
              <Layers className="w-4 h-4 text-violet-intelligence" />
              Cascaded Two-Stage Classification Pipeline
            </h2>
            <p className="text-xs text-text-secondary mt-0.5">
              {modelInfo?.architecture || 'Platt-calibrated Stage 1 binary gate into Stage 2 multiclass taxonomy'}
            </p>
          </div>
          <Badge variant={readiness?.ml_engine?.ready ? 'success' : 'warning'} className="font-mono text-xs">
            {readiness?.ml_engine?.ready ? 'Models Loaded' : 'Warming / Check Status'}
          </Badge>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="p-5 rounded-lg bg-canvas-secondary/70 border border-border-subtle space-y-4 border-l-4 border-l-emerald-signal">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs uppercase text-text-muted font-bold">
                STAGE 1 — BINARY ANOMALY FILTER
              </span>
              <Badge variant="success" className="text-[10px] uppercase font-mono">
                Platt Calibrated
              </Badge>
            </div>

            <div>
              <h3 className="text-base font-bold text-text-primary">Benign vs. Malicious Gate</h3>
              <p className="text-xs text-text-secondary mt-1 leading-relaxed">
                Evaluates incoming {modelInfo?.n_features ?? 39}-feature vectors for malicious probability; anomalous flows escalate to Stage 2 attribution and exact TreeSHAP explanation.
              </p>
            </div>

            <div className="pt-3 border-t border-border-subtle grid grid-cols-3 gap-2 text-center font-mono text-xs">
              <div className="p-2 rounded bg-canvas-primary border border-border-subtle">
                <div className="text-[10px] text-text-muted">MAX DEPTH</div>
                <div className="text-text-primary font-bold mt-0.5">
                  {stage1Hp.max_depth ?? 'N/A'}
                </div>
              </div>
              <div className="p-2 rounded bg-canvas-primary border border-border-subtle">
                <div className="text-[10px] text-text-muted">ESTIMATORS</div>
                <div className="text-emerald-signal font-bold mt-0.5">
                  {stage1Hp.n_estimators ?? 'N/A'}
                </div>
              </div>
              <div className="p-2 rounded bg-canvas-primary border border-border-subtle">
                <div className="text-[10px] text-text-muted">LR</div>
                <div className="text-cyan-electric font-bold mt-0.5">
                  {stage1Hp.learning_rate ?? 'N/A'}
                </div>
              </div>
            </div>
          </div>

          <div className="p-5 rounded-lg bg-canvas-secondary/70 border border-border-subtle space-y-4 border-l-4 border-l-cyan-electric">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs uppercase text-text-muted font-bold">
                STAGE 2 — MULTICLASS ATTRIBUTION
              </span>
              <Badge variant="info" className="text-[10px] uppercase font-mono">
                Threat Taxonomy
              </Badge>
            </div>

            <div>
              <h3 className="text-base font-bold text-text-primary">Fine-Grained Attack Classification</h3>
              <p className="text-xs text-text-secondary mt-1 leading-relaxed">
                Attributes anomalous IoT flows across {modelInfo?.n_attack_classes ?? 33} CICIoT2023 attack signatures (DDoS, DoS, Mirai, Recon, Spoofing, Bruteforce, Web-Based).
              </p>
            </div>

            <div className="pt-3 border-t border-border-subtle grid grid-cols-3 gap-2 text-center font-mono text-xs">
              <div className="p-2 rounded bg-canvas-primary border border-border-subtle">
                <div className="text-[10px] text-text-muted">CLASSES</div>
                <div className="text-cyan-electric font-bold mt-0.5">
                  {modelInfo?.n_attack_classes ?? 'N/A'}
                </div>
              </div>
              <div className="p-2 rounded bg-canvas-primary border border-border-subtle">
                <div className="text-[10px] text-text-muted">MAX DEPTH</div>
                <div className="text-text-primary font-bold mt-0.5">
                  {stage2Hp.max_depth ?? stage1Hp.max_depth ?? 'N/A'}
                </div>
              </div>
              <div className="p-2 rounded bg-canvas-primary border border-border-subtle">
                <div className="text-[10px] text-text-muted">EXPLAINER</div>
                <div className="text-violet-intelligence font-bold mt-0.5">TreeSHAP</div>
              </div>
            </div>
          </div>
        </div>
      </Card>

      {/* Attack Classes & Metadata */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="p-5 md:col-span-2 space-y-4">
          <h3 className="text-xs font-mono uppercase tracking-wider text-text-secondary font-semibold flex items-center gap-2 border-b border-border-subtle pb-2">
            <ShieldAlert className="w-4 h-4 text-crimson-threat" />
            Deployed Attack Classes ({modelInfo?.attack_classes?.length ?? 0})
          </h3>

          {isLoadingModel ? (
            <Skeleton className="h-24 w-full" />
          ) : (modelInfo?.attack_classes?.length ?? 0) === 0 ? (
            <p className="text-xs text-text-muted font-mono">No class mapping reported by backend.</p>
          ) : (
            <div className="flex flex-wrap gap-2 max-h-56 overflow-y-auto pr-1">
              {modelInfo!.attack_classes.map((clsName) => (
                <div
                  key={clsName}
                  className="px-2.5 py-1 rounded-lg bg-canvas-secondary border border-border-subtle font-mono text-[11px] text-text-primary flex items-center gap-2"
                >
                  <span className="w-2 h-2 rounded-full bg-crimson-threat shrink-0" />
                  <span>{clsName}</span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-5 space-y-3">
          <h3 className="text-xs font-mono uppercase tracking-wider text-text-secondary font-semibold border-b border-border-subtle pb-2">
            Runtime Artifact Details
          </h3>
          <div className="space-y-2.5 text-xs font-mono">
            <div className="flex justify-between gap-2">
              <span className="text-text-muted">Version:</span>
              <span className="text-text-primary truncate">{modelInfo?.model_version || 'N/A'}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-text-muted">Timestamp:</span>
              <span className="text-text-primary">{modelInfo?.model_timestamp || 'N/A'}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-text-muted">Feature Vector:</span>
              <span className="text-cyan-electric font-bold">{modelInfo?.n_features ?? 39} Features</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-text-muted">Warmup Latency:</span>
              <span className="text-emerald-signal font-bold">
                {readiness?.ml_engine?.warmup_latency_ms != null
                  ? `${readiness.ml_engine.warmup_latency_ms} ms`
                  : 'N/A'}
              </span>
            </div>
          </div>
        </Card>
      </div>

      {/* Live 39-Feature Schema Explorer */}
      <Card className="p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-4 border-b border-border-subtle pb-3">
          <div>
            <h2 className="text-sm font-semibold text-text-primary flex items-center gap-2">
              <Sliders className="w-4 h-4 text-cyan-electric" />
              Exact Deployed 39-Feature CICIoT2023 Schema
            </h2>
            <p className="text-xs text-text-secondary mt-0.5">
              Ordered input vector aligned with StandardScaler training baselines and TreeSHAP attribution
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-text-muted" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search feature name..."
                className="pl-8 pr-3 py-1.5 bg-canvas-secondary border border-border-subtle rounded text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-cyan-electric font-mono w-48"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter Feature Category"
              className="bg-canvas-secondary border border-border-subtle rounded text-xs px-2.5 py-1.5 text-text-primary focus:outline-none focus:border-cyan-electric font-mono"
            >
              <option value="all">All Categories</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto max-h-[500px]">
          <table className="w-full text-left text-xs font-mono">
            <thead className="bg-canvas-secondary text-text-muted border-b border-border-subtle sticky top-0">
              <tr>
                <th className="py-2.5 px-3">#</th>
                <th className="py-2.5 px-3">Feature Name</th>
                <th className="py-2.5 px-3">Category</th>
                <th className="py-2.5 px-3">Description</th>
                <th className="py-2.5 px-3 text-right">Baseline Mean ± Std</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle/70 font-sans">
              {isLoadingModel ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-text-muted font-mono">
                    Loading model feature schema...
                  </td>
                </tr>
              ) : filteredFeatures.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-text-muted font-mono">
                    No features match your filter.
                  </td>
                </tr>
              ) : (
                filteredFeatures.map((item) => (
                  <tr key={item.name} className="hover:bg-canvas-elevated/60 transition-colors">
                    <td className="py-2.5 px-3 font-mono text-text-muted text-[11px]">{item.index}</td>
                    <td className="py-2.5 px-3 font-mono font-semibold text-text-primary">
                      {item.name}
                    </td>
                    <td className="py-2.5 px-3">
                      <Badge variant="neutral" className="text-[10px] font-mono">
                        {item.category}
                      </Badge>
                    </td>
                    <td className="py-2.5 px-3 text-text-secondary text-xs">{item.description}</td>
                    <td className="py-2.5 px-3 text-right font-mono text-text-secondary text-[11px]">
                      {item.training_mean != null
                        ? `${item.training_mean.toFixed(2)} ± ${(item.training_std ?? 0).toFixed(2)}`
                        : 'Unavailable'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
export default ModelIntelligencePage
