import React from 'react'
import type { FeatureContribution } from '@/services/api/types'
import { formatNumber } from '@/utils/formatters'

interface DivergingShapChartProps {
  features: FeatureContribution[]
  baseValue?: number
}

export const DivergingShapChart: React.FC<DivergingShapChartProps> = ({
  features,
  baseValue,
}) => {
  if (!features || features.length === 0) {
    return (
      <div className="p-6 rounded-2xl bg-canvas-secondary border border-border-subtle text-center text-sm text-text-secondary">
        SHAP attribution vectors are unavailable for this record.
      </div>
    )
  }

  const normalized = features.map((f) => {
    const score = Number(f.contribution ?? f.shap_value ?? 0)
    return { ...f, score }
  })

  const maxAbs = Math.max(
    0.0001,
    ...normalized.map((item) => Math.abs(item.score))
  )

  return (
    <div className="space-y-4">
      {typeof baseValue === 'number' && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-text-secondary px-1">
          <span>
            Baseline model expectation:{' '}
            <strong className="font-mono text-text-primary">{baseValue.toFixed(4)}</strong>
          </span>
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-crimson-threat" />
              Pushes toward Attack
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-prism-mint" />
              Pushes toward Safe
            </span>
          </div>
        </div>
      )}

      <div className="space-y-2.5">
        {normalized.map((item, idx) => {
          const isPositive = item.score >= 0
          const widthPct = Math.min(100, Math.max(4, (Math.abs(item.score) / maxAbs) * 100))
          const signPrefix = isPositive ? '+' : ''
          const baselineMean = item.baseline_mean ?? item.training_mean
          const deviation = item.deviation_sigmas ?? item.z_score

          return (
            <div
              key={`${item.feature}-${idx}`}
              className="p-3.5 rounded-2xl bg-canvas-secondary/75 border border-border-subtle space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="font-mono text-xs sm:text-sm font-bold text-text-primary">
                    {item.feature}
                  </span>
                  <span className="ml-2 text-xs text-text-secondary">
                    Observed:{' '}
                    <strong className="font-mono text-text-primary">
                      {formatNumber(item.value, 2)}
                    </strong>
                    {typeof baselineMean === 'number' && (
                      <span className="text-text-muted ml-1.5">
                        (baseline {formatNumber(baselineMean, 2)}
                        {typeof deviation === 'number' ? `, ${deviation.toFixed(1)}σ` : ''})
                      </span>
                    )}
                  </span>
                </div>

                <span
                  className={
                    isPositive
                      ? 'font-mono text-xs font-bold px-2.5 py-0.5 rounded-full bg-crimson-threat/12 text-crimson-threat'
                      : 'font-mono text-xs font-bold px-2.5 py-0.5 rounded-full bg-prism-mint/16 text-emerald-signal'
                  }
                >
                  {signPrefix}
                  {item.score.toFixed(4)}
                </span>
              </div>

              {/* Centered Diverging Bar Track */}
              <div className="relative h-2.5 rounded-full bg-canvas-primary border border-border-subtle overflow-hidden flex items-center">
                <div className="w-1/2 h-full flex justify-end pr-0.5">
                  {!isPositive && (
                    <div
                      className="h-full rounded-l-full"
                      style={{
                        width: `${widthPct}%`,
                        background: 'linear-gradient(90deg, #50B5A4, #1F8374)',
                      }}
                    />
                  )}
                </div>
                <div className="w-[2px] h-full bg-border-strong shrink-0" />
                <div className="w-1/2 h-full flex justify-start pl-0.5">
                  {isPositive && (
                    <div
                      className="h-full rounded-r-full"
                      style={{
                        width: `${widthPct}%`,
                        background: 'linear-gradient(90deg, #EF72C8, #C93048)',
                      }}
                    />
                  )}
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
