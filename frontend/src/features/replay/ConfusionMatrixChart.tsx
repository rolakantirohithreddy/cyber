import React from 'react'
import { cn } from '@/utils/cn'

interface ConfusionMatrixProps {
  matrix?: {
    true_positive?: number
    false_positive?: number
    true_negative?: number
    false_negative?: number
  }
  className?: string
}

export const ConfusionMatrixChart: React.FC<ConfusionMatrixProps> = ({ matrix, className }) => {
  const tp = matrix?.true_positive ?? 0
  const fp = matrix?.false_positive ?? 0
  const tn = matrix?.true_negative ?? 0
  const fn = matrix?.false_negative ?? 0

  const total = tp + fp + tn + fn

  const accuracy = total > 0 ? ((tp + tn) / total) * 100 : null
  const precision = tp + fp > 0 ? (tp / (tp + fp)) * 100 : null
  const recall = tp + fn > 0 ? (tp / (tp + fn)) * 100 : null
  const f1 =
    precision !== null && recall !== null && precision + recall > 0
      ? (2 * (precision * recall)) / (precision + recall)
      : null

  return (
    <div className={cn('space-y-4', className)}>
      <div className="flex items-center justify-between text-xs border-b border-border-subtle pb-2">
        <h3 className="font-mono uppercase tracking-wider text-text-secondary font-semibold">
          Confusion Matrix &amp; Evaluation Metrics
        </h3>
        <span className="font-mono text-text-muted text-[11px]">
          Total Evaluated:{' '}
          <span className="text-text-primary font-bold">{total.toLocaleString()}</span>
        </span>
      </div>

      {/* 2x2 Matrix */}
      <div className="grid grid-cols-2 gap-3 text-center font-mono text-xs">
        <div className="p-3.5 rounded-lg bg-emerald-signal/10 border border-emerald-signal/35 space-y-1">
          <div className="text-[10px] text-emerald-signal font-bold uppercase tracking-wider">
            TRUE POSITIVE (TP)
          </div>
          <div className="text-2xl font-bold text-emerald-signal tabular-nums">
            {tp.toLocaleString()}
          </div>
          <div className="text-[10px] text-text-muted">Attacks correctly flagged</div>
        </div>

        <div className="p-3.5 rounded-lg bg-crimson-threat/10 border border-crimson-threat/30 space-y-1">
          <div className="text-[10px] text-crimson-threat font-bold uppercase tracking-wider">
            FALSE NEGATIVE (FN)
          </div>
          <div className="text-2xl font-bold text-crimson-threat tabular-nums">
            {fn.toLocaleString()}
          </div>
          <div className="text-[10px] text-text-muted">Attacks missed as benign</div>
        </div>

        <div className="p-3.5 rounded-lg bg-amber-warning/10 border border-amber-warning/30 space-y-1">
          <div className="text-[10px] text-amber-warning font-bold uppercase tracking-wider">
            FALSE POSITIVE (FP)
          </div>
          <div className="text-2xl font-bold text-amber-warning tabular-nums">
            {fp.toLocaleString()}
          </div>
          <div className="text-[10px] text-text-muted">Benign flagged as attack</div>
        </div>

        <div className="p-3.5 rounded-lg bg-canvas-secondary border border-border-subtle space-y-1">
          <div className="text-[10px] text-cyan-electric font-bold uppercase tracking-wider">
            TRUE NEGATIVE (TN)
          </div>
          <div className="text-2xl font-bold text-cyan-electric tabular-nums">
            {tn.toLocaleString()}
          </div>
          <div className="text-[10px] text-text-muted">Benign correctly verified</div>
        </div>
      </div>

      {/* Derived Metric Badges */}
      <div className="grid grid-cols-4 gap-2 pt-2 text-center font-mono text-xs">
        <div className="p-2 rounded bg-canvas-secondary border border-border-subtle">
          <div className="text-[10px] text-text-muted">ACCURACY</div>
          <div className="font-bold text-text-primary mt-0.5">
            {accuracy !== null ? `${accuracy.toFixed(2)}%` : 'N/A'}
          </div>
        </div>
        <div className="p-2 rounded bg-canvas-secondary border border-border-subtle">
          <div className="text-[10px] text-text-muted">PRECISION</div>
          <div className="font-bold text-cyan-electric mt-0.5">
            {precision !== null ? `${precision.toFixed(2)}%` : 'N/A'}
          </div>
        </div>
        <div className="p-2 rounded bg-canvas-secondary border border-border-subtle">
          <div className="text-[10px] text-text-muted">RECALL</div>
          <div className="font-bold text-emerald-signal mt-0.5">
            {recall !== null ? `${recall.toFixed(2)}%` : 'N/A'}
          </div>
        </div>
        <div className="p-2 rounded bg-canvas-secondary border border-border-subtle">
          <div className="text-[10px] text-text-muted">F1-SCORE</div>
          <div className="font-bold text-violet-intelligence mt-0.5">
            {f1 !== null ? `${f1.toFixed(2)}%` : 'N/A'}
          </div>
        </div>
      </div>
    </div>
  )
}
export default ConfusionMatrixChart
