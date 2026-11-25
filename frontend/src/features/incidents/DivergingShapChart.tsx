import React from 'react'
import type { FeatureContribution } from '@/services/api/types'
import { cn } from '@/utils/cn'

interface DivergingShapChartProps {
  features: FeatureContribution[]
  baseValue?: number
  className?: string
}

export const DivergingShapChart: React.FC<DivergingShapChartProps> = ({
  features,
  baseValue = 0.0,
  className,
}) => {
  if (!features || features.length === 0) {
    return (
      <div className="p-6 text-center text-text-muted font-mono text-xs border border-dashed border-border-subtle rounded-lg bg-canvas-secondary/40">
        No TreeSHAP feature contributions were recorded for this incident.
      </div>
    )
  }

  const normalized = features.map((f) => {
    const anyF = f as FeatureContribution & {
      shap_value?: number
      training_mean?: number | null
      training_std?: number | null
      z_score?: number | null
    }
    const contribution = Number(anyF.shap_value ?? anyF.contribution ?? 0)
    const value = Number(anyF.value ?? 0)
    const baselineMean = anyF.training_mean ?? anyF.baseline_mean ?? null
    const baselineStd = anyF.training_std ?? anyF.baseline_std ?? null
    const deviationSigmas = anyF.z_score ?? anyF.deviation_sigmas ?? null
    return {
      feature: anyF.feature || 'unknown',
      value,
      contribution,
      baselineMean: baselineMean != null ? Number(baselineMean) : null,
      baselineStd: baselineStd != null ? Number(baselineStd) : null,
      deviationSigmas: deviationSigmas != null ? Number(deviationSigmas) : null,
    }
  })

  const maxAbsContrib = Math.max(...normalized.map((f) => Math.abs(f.contribution)), 0.05)

  return (
    <div className={cn('space-y-4', className)}>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-crimson-threat" />
            <span className="text-text-secondary font-mono">Pushing toward Attack (+SHAP)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-signal" />
            <span className="text-text-secondary font-mono">Pushing toward Normal (-SHAP)</span>
          </div>
        </div>
        <div className="text-text-muted font-mono text-[11px]">
          Base Value: <span className="text-text-primary font-semibold">{Number(baseValue || 0).toFixed(4)}</span>
        </div>
      </div>

      <div className="space-y-2.5 font-mono text-xs">
        {normalized.map((item, idx) => {
          const isAttack = item.contribution >= 0
          const barWidthPercent = Math.min(100, (Math.abs(item.contribution) / maxAbsContrib) * 100)

          return (
            <div
              key={`${item.feature}-${idx}`}
              className="group p-2.5 rounded-lg bg-canvas-secondary/70 hover:bg-canvas-elevated border border-border-subtle transition-colors"
            >
              <div className="flex items-center justify-between text-[11px] mb-1.5 gap-2">
                <span className="text-text-primary font-semibold truncate max-w-[200px]" title={item.feature}>
                  {item.feature}
                </span>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-text-muted">
                    Val: <span className="text-cyan-electric font-semibold">{item.value.toFixed(2)}</span>
                  </span>
                  <span className={cn('font-bold', isAttack ? 'text-crimson-threat' : 'text-emerald-signal')}>
                    {isAttack ? '+' : ''}
                    {item.contribution.toFixed(4)}
                  </span>
                </div>
              </div>

              <div className="relative h-2 w-full bg-canvas-primary rounded-full overflow-hidden flex items-center border border-border-subtle">
                <div className="absolute left-1/2 top-0 bottom-0 w-[1px] bg-border-strong z-10" />

                <div className="w-1/2 h-full flex justify-end">
                  {!isAttack && (
                    <div
                      className="h-full bg-emerald-signal rounded-l-full transition-all duration-500 ease-out"
                      style={{ width: `${barWidthPercent}%` }}
                    />
                  )}
                </div>

                <div className="w-1/2 h-full flex justify-start">
                  {isAttack && (
                    <div
                      className="h-full bg-crimson-threat rounded-r-full transition-all duration-500 ease-out"
                      style={{ width: `${barWidthPercent}%` }}
                    />
                  )}
                </div>
              </div>

              {item.deviationSigmas !== null && !Number.isNaN(item.deviationSigmas) && (
                <div className="mt-1.5 flex items-center justify-between text-[10px] text-text-muted">
                  <span>
                    Baseline:{' '}
                    {item.baselineMean !== null ? item.baselineMean.toFixed(2) : 'N/A'} ±{' '}
                    {item.baselineStd !== null ? item.baselineStd.toFixed(2) : 'N/A'}
                  </span>
                  <span className={Math.abs(item.deviationSigmas) > 2 ? 'text-amber-warning font-semibold' : ''}>
                    Deviation: {item.deviationSigmas > 0 ? '+' : ''}
                    {item.deviationSigmas.toFixed(1)}σ
                  </span>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
export default DivergingShapChart
