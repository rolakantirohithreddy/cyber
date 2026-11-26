import React, { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Play, Pause, Square, RotateCcw, PlaySquare } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { ConfusionMatrixChart } from './ConfusionMatrixChart'
import {
  controlDatasetReplayApi,
  getDatasetReplayStatusApi,
  startDatasetReplayApi,
} from '@/services/api/simulation'
import { formatNumber } from '@/utils/formatters'

export const DatasetReplayPage: React.FC = () => {
  const queryClient = useQueryClient()
  const [speed, setSpeed] = useState(5)

  const { data: replay } = useQuery({
    queryKey: ['dataset-replay'],
    queryFn: getDatasetReplayStatusApi,
    refetchInterval: 1500,
  })

  const startMutation = useMutation({
    mutationFn: () => startDatasetReplayApi(speed),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['dataset-replay'] }),
  })

  const controlMutation = useMutation({
    mutationFn: (action: 'pause' | 'resume' | 'stop' | 'reset') => controlDatasetReplayApi(action),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['dataset-replay'] }),
  })

  const st = replay?.status || 'idle'

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex-wrap">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl prism-metric-violet text-white flex items-center justify-center">
              <PlaySquare className="w-5 h-5" />
            </div>
            <div>
              <CardTitle>Labeled Evaluation Dataset Replay</CardTitle>
              <p className="text-xs text-text-secondary">
                Replays calibrated CICIoT2023 test flows step-by-step and scores accuracy truthfully.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={st === 'running' ? 'emerald' : st === 'completed' ? 'info' : 'default'}>
              {st}
            </Badge>

            <select
              value={speed}
              onChange={(e) => setSpeed(Number(e.target.value))}
              aria-label="Replay speed multiplier"
              className="px-3 py-1.5 rounded-xl border border-border-subtle bg-canvas-secondary text-xs text-text-primary"
            >
              <option value={1}>1x speed</option>
              <option value={2}>2x speed</option>
              <option value={5}>5x speed</option>
              <option value={10}>10x speed</option>
            </select>

            {st === 'idle' || st === 'stopped' || st === 'completed' ? (
              <Button
                size="sm"
                variant="primary"
                isLoading={startMutation.isPending}
                onClick={() => startMutation.mutate()}
                leftIcon={<Play className="w-3.5 h-3.5" />}
              >
                Start Replay
              </Button>
            ) : st === 'paused' ? (
              <Button
                size="sm"
                variant="mint"
                onClick={() => controlMutation.mutate('resume')}
                leftIcon={<Play className="w-3.5 h-3.5" />}
              >
                Resume
              </Button>
            ) : (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => controlMutation.mutate('pause')}
                leftIcon={<Pause className="w-3.5 h-3.5" />}
              >
                Pause
              </Button>
            )}

            <Button
              size="sm"
              variant="danger"
              onClick={() => controlMutation.mutate('stop')}
              leftIcon={<Square className="w-3.5 h-3.5" />}
            >
              Stop
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => controlMutation.mutate('reset')}
              leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
            >
              Reset
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs font-semibold text-text-secondary">
              <span>
                Processed {formatNumber(replay?.processed_samples || 0)} of {formatNumber(replay?.total_samples || 0)} samples
              </span>
              <span className="font-mono text-text-primary">
                {(replay?.progress_percent || 0).toFixed(1)}%
              </span>
            </div>
            <div className="h-3 rounded-full bg-canvas-secondary overflow-hidden">
              <div
                className="h-full rounded-full kronos-btn-primary transition-all duration-300"
                style={{ width: `${Math.min(100, replay?.progress_percent || 0)}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs sm:text-sm">
            <div className="p-4 rounded-2xl bg-canvas-secondary border border-border-subtle">
              <p className="text-text-secondary">Detected Attacks</p>
              <p className="font-display text-2xl font-extrabold text-crimson-threat mt-1">
                {formatNumber(replay?.detected_attacks || 0)}
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-canvas-secondary border border-border-subtle">
              <p className="text-text-secondary">Detected Benign</p>
              <p className="font-display text-2xl font-extrabold text-emerald-signal mt-1">
                {formatNumber(replay?.detected_benign || 0)}
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-canvas-secondary border border-border-subtle">
              <p className="text-text-secondary">Observed Accuracy</p>
              <p className="font-display text-2xl font-extrabold text-violet-intelligence mt-1">
                {(replay?.accuracy_percent || 0).toFixed(1)}%
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {replay?.confusion_matrix && (
        <Card>
          <CardHeader>
            <CardTitle>Verification Confusion Matrix</CardTitle>
          </CardHeader>
          <CardContent>
            <ConfusionMatrixChart matrix={replay.confusion_matrix} />
          </CardContent>
        </Card>
      )}
    </div>
  )
}
export default DatasetReplayPage
