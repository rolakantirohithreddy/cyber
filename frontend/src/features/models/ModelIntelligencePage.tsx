import React, { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Layers, Play, Cpu, Sparkles } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Skeleton } from '@/components/ui/Skeleton'
import { getModelInfoApi } from '@/services/api/system'
import { getTestPresetsApi, runTestPipelineApi } from '@/services/api/incidents'
import { formatPercent } from '@/utils/formatters'

export const ModelIntelligencePage: React.FC = () => {
  const { data: modelInfo, isLoading } = useQuery({
    queryKey: ['model-info'],
    queryFn: getModelInfoApi,
    staleTime: 60000,
  })

  const { data: presets = [] } = useQuery({
    queryKey: ['testing-presets'],
    queryFn: getTestPresetsApi,
    staleTime: 60000,
  })

  const [selectedPreset, setSelectedPreset] = useState('')
  const [presetResult, setPresetResult] = useState<any | null>(null)

  const runPresetMutation = useMutation({
    mutationFn: (presetName: string) => runTestPipelineApi({ preset_name: presetName }),
    onSuccess: (res) => setPresetResult(res),
  })

  const activePreset = selectedPreset || presets[0]?.name || ''

  return (
    <div className="space-y-6">
      {/* Verified CICIoT2023 Benchmark Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-[22px] prism-metric-violet text-white p-5 space-y-1 shadow-prism-violet">
          <p className="text-xs font-semibold opacity-90">Model Version</p>
          <p className="font-display text-lg font-extrabold truncate">
            {modelInfo?.model_version || 'XGBoost Two-Stage'}
          </p>
          <p className="text-xs opacity-85">{modelInfo?.dataset || 'CICIoT2023 (3,839,370 rows)'}</p>
        </div>

        <div className="rounded-[22px] prism-metric-mint text-white p-5 space-y-1 shadow-prism-card">
          <p className="text-xs font-semibold opacity-95">Stage 1 Detection</p>
          <p className="font-display text-2xl font-extrabold">0.9970 ROC-AUC</p>
          <p className="text-xs opacity-90">5-fold CV mean 0.9910 • Macro F1 0.9049</p>
        </div>

        <div className="rounded-[22px] prism-metric-peach text-[#202031] p-5 space-y-1 shadow-prism-card">
          <p className="text-xs font-semibold opacity-85">Stage 2 Multiclass</p>
          <p className="font-display text-2xl font-extrabold">
            {modelInfo?.n_attack_classes || 33} Attack Classes
          </p>
          <p className="text-xs opacity-85">Weighted Test F1: 0.7782 • CV Macro F1: 0.8370</p>
        </div>

        <div className="rounded-[22px] prism-metric-lime text-[#202031] p-5 space-y-1 shadow-prism-card">
          <p className="text-xs font-semibold opacity-85">Input Schema</p>
          <p className="font-display text-2xl font-extrabold">
            {modelInfo?.n_features || 39} Flow Features
          </p>
          <p className="text-xs opacity-85">Warm TreeSHAP benchmark ~341 ms</p>
        </div>
      </div>

      {/* Interactive Real Model Preset Runner */}
      <Card>
        <CardHeader>
          <CardTitle>
            <Sparkles className="w-4 h-4 text-violet-intelligence" />
            Live Feature Vector Inference Check
          </CardTitle>
          <Badge variant="violet">Real Model Inference</Badge>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
            <div className="flex-1 space-y-1.5">
              <label className="text-xs font-semibold text-text-secondary">
                Verified Calibration Sample Preset
              </label>
              <select
                value={activePreset}
                onChange={(e) => setSelectedPreset(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-border-subtle bg-canvas-secondary text-sm text-text-primary"
              >
                {presets.map((p) => (
                  <option key={p.name} value={p.name}>
                    {p.name} — {p.description}
                  </option>
                ))}
              </select>
            </div>
            <Button
              variant="primary"
              isLoading={runPresetMutation.isPending}
              disabled={!activePreset}
              onClick={() => runPresetMutation.mutate(activePreset)}
              leftIcon={<Play className="w-4 h-4" />}
            >
              Evaluate Feature Vector
            </Button>
          </div>

          {presetResult && (
            <div className="p-4 rounded-2xl bg-canvas-secondary border border-border-subtle grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs sm:text-sm">
              <div>
                <p className="text-text-secondary text-xs">Model Prediction</p>
                <p className="font-display font-bold text-text-primary mt-0.5">
                  {presetResult?.detection?.prediction || presetResult?.prediction || '—'}
                </p>
              </div>
              <div>
                <p className="text-text-secondary text-xs">Confidence</p>
                <p className="font-display font-bold text-violet-intelligence mt-0.5">
                  {formatPercent(presetResult?.detection?.confidence ?? presetResult?.confidence)}
                </p>
              </div>
              <div>
                <p className="text-text-secondary text-xs">Risk Severity</p>
                <p className="font-bold text-text-primary mt-0.5">
                  {presetResult?.risk_assessment?.risk_label || presetResult?.risk_label || 'Low'}
                </p>
              </div>
              <div>
                <p className="text-text-secondary text-xs">SHAP Top Feature</p>
                <p className="font-mono text-xs text-text-primary mt-0.5 truncate">
                  {presetResult?.detection?.top_features?.[0]?.feature || '—'}
                </p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Attack Taxonomy + 39 Features Catalog */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>
              <Layers className="w-4 h-4 text-prism-violet" />
              Stage 2 Attack Taxonomy
            </CardTitle>
            <Badge variant="info">{modelInfo?.attack_classes?.length || 0} classes</Badge>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Skeleton className="h-56" />
            ) : (
              <div className="flex flex-wrap gap-2">
                {(modelInfo?.attack_classes || []).map((cls) => (
                  <span
                    key={cls}
                    className="px-2.5 py-1 rounded-xl bg-canvas-secondary border border-border-subtle font-mono text-xs text-text-primary"
                  >
                    {cls}
                  </span>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>
              <Cpu className="w-4 h-4 text-prism-mint" />
              39 Network Flow Features &amp; Baseline Statistics
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto max-h-[420px]">
            {isLoading ? (
              <div className="p-5">
                <Skeleton className="h-48" />
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-canvas-primary border-b border-border-subtle">
                  <tr className="text-[11px] font-bold uppercase tracking-wider text-text-secondary">
                    <th className="py-2.5 px-4">#</th>
                    <th className="py-2.5 px-4">Feature Name</th>
                    <th className="py-2.5 px-4">Category</th>
                    <th className="py-2.5 px-4">Mean</th>
                    <th className="py-2.5 px-4">Std Dev</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {(modelInfo?.feature_schema || []).map((f) => (
                    <tr key={f.name} className="hover:bg-canvas-secondary/60">
                      <td className="py-2 px-4 font-mono text-text-muted">{f.index + 1}</td>
                      <td className="py-2 px-4 font-mono font-bold text-text-primary">{f.name}</td>
                      <td className="py-2 px-4 text-text-secondary">{f.category}</td>
                      <td className="py-2 px-4 font-mono text-text-secondary">
                        {f.training_mean !== null ? f.training_mean.toFixed(2) : '—'}
                      </td>
                      <td className="py-2 px-4 font-mono text-text-secondary">
                        {f.training_std !== null ? f.training_std.toFixed(2) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
export default ModelIntelligencePage
