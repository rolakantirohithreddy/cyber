import React from 'react'
import { formatNumber } from '@/utils/formatters'

interface ConfusionMatrixChartProps {
  matrix: {
    true_positive: number
    false_positive: number
    true_negative: number
    false_negative: number
  }
}

export const ConfusionMatrixChart: React.FC<ConfusionMatrixChartProps> = ({ matrix }) => {
  const tp = matrix?.true_positive || 0
  const fp = matrix?.false_positive || 0
  const tn = matrix?.true_negative || 0
  const fn = matrix?.false_negative || 0

  const total = tp + fp + tn + fn
  const accuracy = total > 0 ? ((tp + tn) / total) * 100 : 0
  const precision = tp + fp > 0 ? (tp / (tp + fp)) * 100 : 0
  const recall = tp + fn > 0 ? (tp / (tp + fn)) * 100 : 0

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div className="p-4 rounded-2xl bg-prism-mint/14 border border-prism-mint/35 space-y-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-signal">
            TRUE POSITIVE (TP)
          </p>
          <p className="font-display text-2xl font-extrabold text-text-primary">
            {formatNumber(tp)}
          </p>
          <p className="text-xs text-text-secondary">Attacks accurately identified</p>
        </div>

        <div className="p-4 rounded-2xl bg-prism-peach/22 border border-prism-peach/50 space-y-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-amber-warning">
            FALSE POSITIVE (FP)
          </p>
          <p className="font-display text-2xl font-extrabold text-text-primary">
            {formatNumber(fp)}
          </p>
          <p className="text-xs text-text-secondary">Benign flows flagged as suspicious</p>
        </div>

        <div className="p-4 rounded-2xl bg-prism-blue/14 border border-prism-blue/35 space-y-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-blue-info">
            TRUE NEGATIVE (TN)
          </p>
          <p className="font-display text-2xl font-extrabold text-text-primary">
            {formatNumber(tn)}
          </p>
          <p className="text-xs text-text-secondary">Benign flows verified safe</p>
        </div>

        <div className="p-4 rounded-2xl bg-crimson-threat/12 border border-crimson-threat/35 space-y-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-crimson-threat">
            FALSE NEGATIVE (FN)
          </p>
          <p className="font-display text-2xl font-extrabold text-text-primary">
            {formatNumber(fn)}
          </p>
          <p className="text-xs text-text-secondary">Attacks missed or under-scored</p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div className="p-3.5 rounded-2xl bg-canvas-secondary border border-border-subtle text-center">
          <p className="text-[11px] font-bold uppercase tracking-wider text-text-secondary">
            ACCURACY
          </p>
          <p className="font-display text-xl font-extrabold text-violet-intelligence mt-1">
            {accuracy.toFixed(1)}%
          </p>
        </div>
        <div className="p-3.5 rounded-2xl bg-canvas-secondary border border-border-subtle text-center">
          <p className="text-[11px] font-bold uppercase tracking-wider text-text-secondary">
            PRECISION
          </p>
          <p className="font-display text-xl font-extrabold text-emerald-signal mt-1">
            {precision.toFixed(1)}%
          </p>
        </div>
        <div className="p-3.5 rounded-2xl bg-canvas-secondary border border-border-subtle text-center">
          <p className="text-[11px] font-bold uppercase tracking-wider text-text-secondary">
            RECALL
          </p>
          <p className="font-display text-xl font-extrabold text-text-primary mt-1">
            {recall.toFixed(1)}%
          </p>
        </div>
      </div>
    </div>
  )
}
export default ConfusionMatrixChart
