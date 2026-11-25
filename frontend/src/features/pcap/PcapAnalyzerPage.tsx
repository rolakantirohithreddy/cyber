import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import {
  FileCode,
  Upload,
  CheckCircle2,
  AlertTriangle,
  Activity,
  Layers,
  ArrowRight,
  ShieldAlert,
  Clock,
  HardDrive,
  FileText,
} from 'lucide-react'
import { uploadPcapFileApi } from '@/services/api/simulation'
import type { PcapAnalysisResult } from '@/services/api/types'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { GlossaryTerm, PageIntroBanner } from '@/components/ui/GlossaryTerm'
import { cn } from '@/utils/cn'
import { formatBytes, formatPercent } from '@/utils/formatters'
import { useNotificationStore } from '@/stores/notificationStore'

export const PcapAnalyzerPage: React.FC = () => {
  const navigate = useNavigate()
  const { addToast } = useNotificationStore()

  // State
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [uploadProgress, setUploadProgress] = useState<number>(0)
  const [isDragging, setIsDragging] = useState(false)
  const [analysisResult, setAnalysisResult] = useState<PcapAnalysisResult | null>(null)

  // Upload Mutation
  const uploadMutation = useMutation({
    mutationFn: (file: File) =>
      uploadPcapFileApi(file, (progressEvent) => {
        if (progressEvent.total) {
          const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total)
          setUploadProgress(percent)
        }
      }),
    onSuccess: (data) => {
      setAnalysisResult(data)
      addToast({
        title: 'PCAP Analysis Complete',
        message: `Extracted ${data.total_flows} flows and detected ${data.attacks_detected} attacks.`,
        type: 'success',
      })
    },
    onError: (err: any) => {
      addToast({
        title: 'PCAP Analysis Failed',
        message: err.response?.data?.detail || err.message || 'Error processing packet capture.',
        type: 'danger',
      })
    },
  })

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const file = e.dataTransfer.files[0]
      if (
        file.name.endsWith('.pcap') ||
        file.name.endsWith('.pcapng') ||
        file.name.endsWith('.cap')
      ) {
        setSelectedFile(file)
        setAnalysisResult(null)
      } else {
        addToast({
          title: 'Invalid File Format',
          message: 'Please upload a valid .pcap, .pcapng, or .cap network capture file.',
          type: 'danger',
        })
      }
    }
  }

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      setSelectedFile(e.target.files[0])
      setAnalysisResult(null)
    }
  }

  const handleStartAnalysis = () => {
    if (!selectedFile) return
    setUploadProgress(0)
    uploadMutation.mutate(selectedFile)
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs uppercase tracking-widest text-aurora-cyan">
              Laboratory
            </span>
            <span className="text-text-tertiary">/</span>
            <span className="text-xs text-text-secondary">Forensics</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-text-primary font-display flex items-center gap-3">
            <FileCode className="w-6 h-6 text-aurora-violet" />
            Offline PCAP Threat Analyzer
          </h1>
          <p className="text-sm text-text-secondary mt-1">
            Upload raw Wireshark/tcpdump PCAP captures for 39-feature extraction and{' '}
            <GlossaryTerm termKey="agent execution" label="multi-agent" /> incident escalation
          </p>
        </div>
      </div>

      <PageIntroBanner
        title="Offline Forensic Packet Inspection"
        dataKind="simulated"
        safetyNote="Sandboxed capture parsing · Read-only forensic flow extraction"
        description="Upload a saved `.pcap`, `.pcapng`, or `.cap` file to run the same KRONOS detector offline without needing live network traffic."
        nextAction="Drag or choose a capture file below, then click Execute Threat Extraction."
      />

      {/* Upload Zone */}
      <Card className="p-6">
        <div
          onDragOver={(e) => {
            e.preventDefault()
            setIsDragging(true)
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={cn(
            'border-2 border-dashed rounded-xl p-8 text-center transition-all flex flex-col items-center justify-center cursor-pointer',
            isDragging
              ? 'border-aurora-cyan bg-aurora-cyan/10'
              : 'border-border-default hover:border-border-strong bg-canvas-elevated/40'
          )}
          onClick={() => document.getElementById('pcap-file-input')?.click()}
        >
          <input
            id="pcap-file-input"
            type="file"
            accept=".pcap,.pcapng,.cap"
            onChange={handleFileSelect}
            className="hidden"
          />

          <div className="w-14 h-14 rounded-full bg-canvas-elevated border border-border-subtle flex items-center justify-center mb-3">
            <Upload className="w-6 h-6 text-aurora-cyan" />
          </div>

          <h3 className="font-semibold text-text-primary text-sm">
            {selectedFile ? selectedFile.name : 'Drag and drop Wireshark PCAP file here'}
          </h3>
          <p className="text-xs text-text-secondary mt-1 font-mono">
            {selectedFile
              ? `${formatBytes(selectedFile.size)} • Click to choose a different file`
              : 'Supports standard .pcap, .pcapng, and .cap captures (up to 50 MB)'}
          </p>

          {selectedFile && !uploadMutation.isPending && (
            <div className="mt-4" onClick={(e) => e.stopPropagation()}>
              <Button
                variant="primary"
                onClick={handleStartAnalysis}
                icon={<Activity className="w-4 h-4" />}
              >
                Execute Threat Extraction
              </Button>
            </div>
          )}
        </div>

        {/* Upload & Processing Progress Bar */}
        {uploadMutation.isPending && (
          <div className="mt-5 space-y-2">
            <div className="flex justify-between text-xs font-mono">
              <span className="text-text-secondary">
                {uploadProgress < 100
                  ? `Uploading capture: ${uploadProgress}%`
                  : 'Analyzing packets & running TreeSHAP inference...'}
              </span>
              <span className="text-aurora-cyan font-bold">{uploadProgress}%</span>
            </div>
            <div className="w-full h-2 bg-canvas-elevated rounded-full overflow-hidden border border-border-subtle">
              <div
                className="h-full bg-gradient-to-r from-cyan-500 to-violet-500 transition-all duration-200"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
          </div>
        )}
      </Card>

      {/* Analysis Results View */}
      {analysisResult && (
        <div className="space-y-6">
          {/* Results Summary Row */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Card className="p-4 border-l-4 border-l-cyan-500">
              <div className="text-xs font-mono text-text-secondary uppercase">Total Packets</div>
              <div className="text-2xl font-bold font-mono text-text-primary mt-1 tabular-nums">
                {analysisResult.total_packets.toLocaleString()}
              </div>
              <div className="text-[11px] text-text-tertiary mt-0.5">Parsed frames</div>
            </Card>

            <Card className="p-4 border-l-4 border-l-emerald-500">
              <div className="text-xs font-mono text-text-secondary uppercase">Extracted Flows</div>
              <div className="text-2xl font-bold font-mono text-status-safe mt-1 tabular-nums">
                {analysisResult.total_flows.toLocaleString()}
              </div>
              <div className="text-[11px] text-text-tertiary mt-0.5">Bidirectional sessions</div>
            </Card>

            <Card className="p-4 border-l-4 border-l-rose-500">
              <div className="text-xs font-mono text-text-secondary uppercase">Attacks Flagged</div>
              <div className="text-2xl font-bold font-mono text-crimson-threat mt-1 tabular-nums">
                {analysisResult.attacks_detected.toLocaleString()}
              </div>
              <div className="text-[11px] text-text-tertiary mt-0.5">Anomalous flows</div>
            </Card>

            <Card className="p-4 border-l-4 border-l-violet-500">
              <div className="text-xs font-mono text-text-muted uppercase">Capture Duration</div>
              <div className="text-2xl font-bold font-mono text-violet-intelligence mt-1 tabular-nums">
                {Number(analysisResult.duration_seconds ?? 0).toFixed(2)}s
              </div>
              <div className="text-[11px] text-text-muted mt-0.5">Total timeframe</div>
            </Card>
          </div>

          {/* Generated Incidents Table */}
          <Card className="p-5">
            <div className="flex items-center justify-between border-b border-border-subtle pb-3 mb-4">
              <h2 className="text-sm font-semibold text-text-primary flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-crimson-threat" />
                Detected Security Incidents ({(analysisResult.incidents || []).length})
              </h2>
              <span className="font-mono text-xs text-text-muted">
                Escalated to Multi-Agent Response
              </span>
            </div>

            {(analysisResult.incidents || []).length === 0 ? (
              <div className="p-8 text-center text-text-muted font-mono text-xs">
                No attack patterns detected in this capture. All flows classified as Benign baseline.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs font-mono">
                  <thead className="bg-canvas-secondary text-text-muted border-b border-border-subtle">
                    <tr>
                      <th className="py-2.5 px-3">Incident ID</th>
                      <th className="py-2.5 px-3">Attacker IP</th>
                      <th className="py-2.5 px-3">Target IP</th>
                      <th className="py-2.5 px-3">Attack Classification</th>
                      <th className="py-2.5 px-3">Risk Tier</th>
                      <th className="py-2.5 px-3">Confidence</th>
                      <th className="py-2.5 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle/70 font-sans">
                    {(analysisResult.incidents || []).map((inc) => (
                      <tr key={inc.id} className="hover:bg-canvas-elevated/60 transition-colors">
                        <td className="py-3 px-3 font-mono font-bold text-text-primary">
                          #{inc.id}
                        </td>
                        <td className="py-3 px-3 font-mono text-cyan-electric">{inc.source_ip || 'Unknown'}</td>
                        <td className="py-3 px-3 font-mono text-text-secondary">
                          {inc.destination_ip || 'N/A'}
                        </td>
                        <td className="py-3 px-3 font-semibold text-crimson-threat">
                          {inc.attack_type}
                        </td>
                        <td className="py-3 px-3">
                          <Badge variant="danger" className="text-[10px] uppercase font-mono">
                            {inc.risk_label}
                          </Badge>
                        </td>
                        <td className="py-3 px-3 font-mono font-bold text-text-primary">
                          {formatPercent(inc.confidence)}
                        </td>
                        <td className="py-3 px-3 text-right">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => navigate(`/app/incidents/${inc.id}`)}
                            icon={<ArrowRight className="w-3.5 h-3.5" />}
                          >
                            Investigate
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  )
}
export default PcapAnalyzerPage