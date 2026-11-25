import React, { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Play,
  Pause,
  Square,
  RotateCcw,
  FastForward,
  Activity,
  Layers,
  Database,
  CheckCircle2,
  AlertTriangle,
  Zap,
} from 'lucide-react'
import {
  startDatasetReplayApi,
  getDatasetReplayStatusApi,
  controlDatasetReplayApi,
} from '@/services/api/simulation'
import type { ReplayMetrics } from '@/services/api/types'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { GlossaryTerm, PageIntroBanner } from '@/components/ui/GlossaryTerm'
import { ConfusionMatrixChart } from './ConfusionMatrixChart'
import { cn } from '@/utils/cn'
import { formatPercent } from '@/utils/formatters'
import { useNotificationStore } from '@/stores/notificationStore'

export const DatasetReplayPage: React.FC = () => {
  const queryClient = useQueryClient()
  const { addToast } = useNotificationStore()
  const [speedMultiplier, setSpeedMultiplier] = useState<number>(5.0)

  // Status Query (polls every 1 second when active)
  const { data: replayStatus } = useQuery({
    queryKey: ['dataset-replay-status'],
    queryFn: getDatasetReplayStatusApi,
    refetchInterval: (query) => {
      const state = query.state.data?.status
      return state === 'running' ? 1000 : 4000
    },
  })

  // Start Mutation
  const startMutation = useMutation({
    mutationFn: () => startDatasetReplayApi(speedMultiplier),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['dataset-replay-status'] })
      addToast({
        title: 'Dataset Replay Initiated',
        message: `Evaluation replay started at ${speedMultiplier}x speed.`,
        type: 'success',
      })
    },
    onError: (err: any) => {
      addToast({
        title: 'Replay Failed to Start',
        message: err.message || 'Error initializing evaluation dataset.',
        type: 'danger',
      })
    },
  })

  // Control Mutation (pause / resume / stop / reset)
  const controlMutation = useMutation({
    mutationFn: (action: 'pause' | 'resume' | 'stop' | 'reset') => controlDatasetReplayApi(action),
    onSuccess: (_, action) => {
      queryClient.invalidateQueries({ queryKey: ['dataset-replay-status'] })
      addToast({
        title: `Replay ${action.toUpperCase()}`,
        message: `Command sent to evaluation replay worker.`,
        type: 'info',
      })
    },
  })

  const isRunning = replayStatus?.status === 'running'
  const isPaused = replayStatus?.status === 'paused'
  const progressPercent = replayStatus?.progress_percent ?? 0
  const totalSamples = replayStatus?.total_samples ?? 0
  const processedSamples = replayStatus?.processed_samples ?? 0

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs uppercase tracking-widest text-cyan-electric">
              Laboratory
            </span>
            <span className="text-text-muted">/</span>
            <span className="text-xs text-text-secondary">Evaluation Engine</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-text-primary font-display flex items-center gap-3">
            <Database className="w-6 h-6 text-cyan-electric" />
            Evaluation Dataset Replay &amp; Benchmarking
          </h1>
          <p className="text-sm text-text-secondary mt-1">
            Replays pre-recorded IoT intrusion test sets through the live two-stage{' '}
            <GlossaryTerm termKey="xgboost" label="XGBoost" /> pipeline
          </p>
        </div>

        {/* Live Replay State Badge */}
        <div className="flex items-center gap-3">
          <Badge
            variant={isRunning ? 'success' : isPaused ? 'warning' : 'neutral'}
            className="text-xs uppercase font-mono px-3 py-1"
          >
            {replayStatus?.status ?? 'IDLE'}
          </Badge>
        </div>
      </div>

      <PageIntroBanner
        title="Recorded Dataset Benchmark (Simulated Traffic)"
        dataKind="simulated"
        safetyNote="Pre-recorded research evaluation flows · Separate from live NIC monitoring"
        description="Use this Developer Tool to verify classifier accuracy, speed, and confusion matrix behavior against held-out IoT benchmark samples."
        nextAction="Choose a replay speed below and click Start Dataset Replay to measure precision and latency."
      />

      {/* Control Strip */}
      <Card className="p-5">
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
          {/* Action Buttons */}
          <div className="flex items-center gap-2">
            {!isRunning ? (
              <Button
                variant="primary"
                onClick={() => startMutation.mutate()}
                disabled={startMutation.isPending}
                icon={<Play className="w-4 h-4 fill-current" />}
              >
                {startMutation.isPending ? 'Starting...' : isPaused ? 'Resume Replay' : 'Start Dataset Replay'}
              </Button>
            ) : (
              <Button
                variant="secondary"
                onClick={() => controlMutation.mutate('pause')}
                disabled={controlMutation.isPending}
                icon={<Pause className="w-4 h-4 fill-current" />}
              >
                Pause
              </Button>
            )}

            <Button
              variant="danger"
              onClick={() => controlMutation.mutate('stop')}
              disabled={(!isRunning && !isPaused) || controlMutation.isPending}
              icon={<Square className="w-4 h-4 fill-current" />}
            >
              Stop
            </Button>

            <Button
              variant="outline"
              onClick={() => controlMutation.mutate('reset')}
              disabled={controlMutation.isPending}
              icon={<RotateCcw className="w-4 h-4" />}
            >
              Reset
            </Button>
          </div>

          {/* Speed Multiplier Picker */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono text-text-muted flex items-center gap-1">
              <FastForward className="w-3.5 h-3.5 text-cyan-electric" />
              Replay Speed:
            </span>
            <div className="flex items-center bg-canvas-secondary rounded-lg p-0.5 border border-border-subtle">
              {[1, 2, 5, 10, 50].map((s) => (
                <button
                  key={s}
                  type="button"
                  disabled={isRunning}
                  onClick={() => setSpeedMultiplier(s)}
                  className={cn(
                    'px-2.5 py-1 text-xs font-mono rounded transition-colors',
                    speedMultiplier === s
                      ? 'bg-cyan-electric/15 text-cyan-electric font-bold'
                      : 'text-text-secondary hover:text-text-primary disabled:opacity-40'
                  )}
                >
                  {s}x
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="mt-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-mono">
            <span className="text-text-secondary">
              Processed: <span className="text-text-primary font-bold">{processedSamples.toLocaleString()}</span> / {totalSamples.toLocaleString()} flows
            </span>
            <span className="text-cyan-electric font-bold">{progressPercent.toFixed(1)}%</span>
          </div>

          <div className="w-full h-2.5 bg-canvas-secondary rounded-full overflow-hidden border border-border-subtle">
            <div
              className="h-full bg-gradient-to-r from-cyan-500 to-emerald-400 rounded-full transition-all duration-300"
              style={{ width: `${Math.min(100, progressPercent)}%` }}
            />
          </div>
        </div>
      </Card>

      {/* Real-time KPI Counters */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="p-4 border-l-4 border-l-cyan-500">
          <div className="text-xs font-mono text-text-muted uppercase">Observed Accuracy</div>
          <div className="text-2xl font-bold font-mono text-cyan-electric mt-1 tabular-nums">
            {processedSamples > 0 && replayStatus?.accuracy_percent !== undefined
              ? `${replayStatus.accuracy_percent.toFixed(2)}%`
              : 'N/A'}
          </div>
          <div className="text-[11px] text-text-muted mt-0.5">
            {processedSamples > 0 ? 'Ground-truth alignment' : 'Start replay to evaluate'}
          </div>
        </Card>

        <Card className="p-4 border-l-4 border-l-rose-500">
          <div className="text-xs font-mono text-text-muted uppercase">Attacks Flagged</div>
          <div className="text-2xl font-bold font-mono text-crimson-threat mt-1 tabular-nums">
            {(replayStatus?.detected_attacks ?? 0).toLocaleString()}
          </div>
          <div className="text-[11px] text-text-muted mt-0.5">Escalated to multi-agent</div>
        </Card>

        <Card className="p-4 border-l-4 border-l-emerald-500">
          <div className="text-xs font-mono text-text-muted uppercase">Benign Flows</div>
          <div className="text-2xl font-bold font-mono text-emerald-signal mt-1 tabular-nums">
            {(replayStatus?.detected_benign ?? 0).toLocaleString()}
          </div>
          <div className="text-[11px] text-text-muted mt-0.5">Clean baseline traffic</div>
        </Card>

        <Card className="p-4 border-l-4 border-l-violet-500">
          <div className="text-xs font-mono text-text-muted uppercase">Avg Pipeline Latency</div>
          <div className="text-2xl font-bold font-mono text-violet-intelligence mt-1 tabular-nums">
            {(replayStatus as any)?.avg_latency_ms
              ? `${Number((replayStatus as any).avg_latency_ms).toFixed(1)} ms`
              : 'N/A'}
          </div>
          <div className="text-[11px] text-text-muted mt-0.5">At {speedMultiplier}x speed setting</div>
        </Card>
      </div>

      {/* Embedded Confusion Matrix */}
      <Card className="p-6">
        <ConfusionMatrixChart matrix={replayStatus?.confusion_matrix} />
      </Card>
    </div>
  )
}
export default DatasetReplayPage