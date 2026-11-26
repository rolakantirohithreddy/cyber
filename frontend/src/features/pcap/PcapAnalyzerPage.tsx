import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { FileCode2, UploadCloud, ArrowRight, AlertCircle, CheckCircle2 } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { uploadPcapFileApi } from '@/services/api/simulation'
import type { PcapAnalysisResult } from '@/services/api/types'
import { useNotificationStore } from '@/stores/notificationStore'
import { formatBytes, formatNumber, formatPercent } from '@/utils/formatters'

export const PcapAnalyzerPage: React.FC = () => {
  const navigate = useNavigate()
  const addToast = useNotificationStore((s) => s.addToast)
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [progress, setProgress] = useState<number>(0)
  const [result, setResult] = useState<PcapAnalysisResult | null>(null)

  const uploadMutation = useMutation({
    mutationFn: (file: File) =>
      uploadPcapFileApi(file, (evt) => {
        if (evt.total) setProgress(Math.round((evt.loaded / evt.total) * 100))
      }),
    onSuccess: (res) => {
      setResult(res)
      addToast({
        type: 'success',
        title: 'PCAP Analysis Finished',
        message: `Extracted ${res.flows_extracted ?? res.total_flows ?? 0} flows and found ${res.attacks_detected} alerts.`,
      })
    },
    onError: (err: any) => {
      addToast({
        type: 'danger',
        title: 'PCAP Analysis Failed',
        message: err?.response?.data?.detail || 'Invalid capture file or processing failure.',
      })
    },
  })

  const handleAnalyze = () => {
    if (!selectedFile) return
    setProgress(0)
    setResult(null)
    uploadMutation.mutate(selectedFile)
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl prism-metric-violet text-white flex items-center justify-center">
              <FileCode2 className="w-5 h-5" />
            </div>
            <div>
              <CardTitle>Offline Packet Capture (.pcap / .pcapng) Analyzer</CardTitle>
              <p className="text-xs text-text-secondary">
                Upload network captures to reconstruct flows and classify threats using Two-Stage XGBoost + TreeSHAP.
              </p>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <label className="block border-2 border-dashed border-border-strong hover:border-prism-violet rounded-[22px] p-8 text-center bg-canvas-secondary/50 cursor-pointer transition-colors">
            <input
              type="file"
              accept=".pcap,.pcapng,.cap"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0] || null
                setSelectedFile(file)
                setResult(null)
              }}
            />
            <UploadCloud className="w-10 h-10 text-violet-intelligence mx-auto mb-3" />
            <p className="font-display text-sm sm:text-base font-bold text-text-primary">
              {selectedFile ? selectedFile.name : 'Choose a .pcap or .pcapng capture file'}
            </p>
            <p className="text-xs text-text-secondary mt-1">
              {selectedFile
                ? `Size: ${formatBytes(selectedFile.size)} — Click Analyze Capture below`
                : 'Files stay local to your KRONOS backend server.'}
            </p>
          </label>

          {uploadMutation.isPending && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-text-secondary">
                <span>Uploading and analyzing packet flows...</span>
                <span className="font-mono">{progress}%</span>
              </div>
              <div className="h-2.5 rounded-full bg-canvas-secondary overflow-hidden">
                <div
                  className="h-full kronos-btn-primary transition-all"
                  style={{ width: `${Math.max(10, progress)}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex justify-end">
            <Button
              variant="primary"
              size="md"
              disabled={!selectedFile}
              isLoading={uploadMutation.isPending}
              onClick={handleAnalyze}
            >
              Analyze Capture
            </Button>
          </div>
        </CardContent>
      </Card>

      {result && (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              {result.error ? (
                <AlertCircle className="w-5 h-5 text-crimson-threat" />
              ) : (
                <CheckCircle2 className="w-5 h-5 text-emerald-signal" />
              )}
              <CardTitle>Analysis Results: {result.filename || selectedFile?.name}</CardTitle>
            </div>
            <Badge variant={result.attacks_detected > 0 ? 'danger' : 'emerald'}>
              {result.attacks_detected} Threats Found
            </Badge>
          </CardHeader>

          <CardContent className="space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 text-xs sm:text-sm">
              <div className="p-3.5 rounded-2xl bg-canvas-secondary border border-border-subtle">
                <p className="text-text-secondary">Packets Parsed</p>
                <p className="font-display text-xl font-extrabold text-text-primary mt-1">
                  {formatNumber(result.packet_count ?? result.packets_analyzed ?? result.total_packets ?? 0)}
                </p>
              </div>
              <div className="p-3.5 rounded-2xl bg-canvas-secondary border border-border-subtle">
                <p className="text-text-secondary">Flows Extracted</p>
                <p className="font-display text-xl font-extrabold text-violet-intelligence mt-1">
                  {formatNumber(result.flows_extracted ?? result.total_flows ?? 0)}
                </p>
              </div>
              <div className="p-3.5 rounded-2xl bg-canvas-secondary border border-border-subtle">
                <p className="text-text-secondary">Attacks Flagged</p>
                <p className="font-display text-xl font-extrabold text-crimson-threat mt-1">
                  {formatNumber(result.attacks_detected)}
                </p>
              </div>
              <div className="p-3.5 rounded-2xl bg-canvas-secondary border border-border-subtle">
                <p className="text-text-secondary">Processing Time</p>
                <p className="font-display text-xl font-extrabold text-text-primary mt-1">
                  {result.analysis_time_ms ? `${result.analysis_time_ms.toFixed(0)} ms` : `${(result.duration_seconds || 0).toFixed(2)}s`}
                </p>
              </div>
            </div>

            {(result.incidents || result.incidents_created || []).length > 0 && (
              <div className="space-y-2">
                <h3 className="font-display text-sm font-bold text-text-primary">
                  Incidents Created from Capture
                </h3>
                {(result.incidents || []).map((inc) => (
                  <div
                    key={inc.id}
                    className="p-3.5 rounded-2xl bg-canvas-secondary border border-border-subtle flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <p className="font-display text-sm font-bold text-text-primary">
                        #{inc.id} {inc.attack_type}
                      </p>
                      <p className="text-xs font-mono text-text-secondary">
                        {inc.source_ip} • {formatPercent(inc.confidence)}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => navigate(`/app/incidents/${inc.id}`)}
                      rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                    >
                      Investigate
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
export default PcapAnalyzerPage
