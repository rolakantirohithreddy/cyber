import React, { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  FileText,
  Download,
  Award,
  Search,
  CheckCircle2,
  FileCheck,
  AlertCircle,
} from 'lucide-react'
import {
  listIncidentsApi,
  downloadIncidentPdfApi,
  downloadSessionSummaryPdfApi,
} from '@/services/api/incidents'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Skeleton } from '@/components/ui/Skeleton'
import { getSeverityVariant } from '@/utils/formatters'
import { useNotificationStore } from '@/stores/notificationStore'

export const ReportsPage: React.FC = () => {
  const { addToast } = useNotificationStore()
  const [searchTerm, setSearchTerm] = useState('')
  const [isExportingSummary, setIsExportingSummary] = useState(false)
  const [downloadingId, setDownloadingId] = useState<number | null>(null)

  const { data: incidents = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: ['incidents'],
    queryFn: () => listIncidentsApi({ limit: 50 }),
  })

  const handleDownloadSessionSummary = async () => {
    setIsExportingSummary(true)
    try {
      const blob = await downloadSessionSummaryPdfApi()
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `KRONOS_SOC_Session_Summary_${new Date().toISOString().slice(0, 10)}.pdf`
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.URL.revokeObjectURL(url)
      addToast({
        title: 'Executive Report Downloaded',
        message: 'Full session summary PDF exported successfully.',
        type: 'success',
      })
    } catch (err: any) {
      addToast({
        title: 'Export Failed',
        message: err?.response?.data?.detail || err.message || 'Could not generate session summary PDF.',
        type: 'danger',
      })
    } finally {
      setIsExportingSummary(false)
    }
  }

  const handleDownloadIncidentReport = async (id: number) => {
    setDownloadingId(id)
    try {
      const blob = await downloadIncidentPdfApi(id)
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `KRONOS_Incident_${id}_Investigation_Dossier.pdf`
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.URL.revokeObjectURL(url)
      addToast({
        title: 'Incident Dossier Exported',
        message: `Incident #${id} technical investigation report downloaded.`,
        type: 'success',
      })
    } catch (err: any) {
      addToast({
        title: 'Export Failed',
        message: err?.response?.data?.detail || err.message || 'Could not export incident PDF.',
        type: 'danger',
      })
    } finally {
      setDownloadingId(null)
    }
  }

  const q = searchTerm.trim().toLowerCase()
  const filteredIncidents = incidents.filter(
    (inc) =>
      !q ||
      (inc.attack_type || '').toLowerCase().includes(q) ||
      (inc.source_ip || '').toLowerCase().includes(q) ||
      (inc.request_id || '').toLowerCase().includes(q) ||
      String(inc.id) === q
  )

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs uppercase tracking-widest text-aurora-cyan">
              Operations
            </span>
            <span className="text-text-tertiary">/</span>
            <span className="text-xs text-text-secondary">Executive Dossiers</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-text-primary font-display flex items-center gap-3">
            <FileText className="w-6 h-6 text-aurora-cyan" />
            Incident Reports &amp; Executive Compliance Dossiers
          </h1>
          <p className="text-sm text-text-secondary mt-1">
            Generate grounded forensic documentation with TreeSHAP attributions and multi-agent decision logs
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Button
            variant="primary"
            onClick={handleDownloadSessionSummary}
            disabled={isExportingSummary}
            icon={<Download className="w-4 h-4" />}
          >
            {isExportingSummary ? 'Synthesizing PDF...' : 'Export Session Summary PDF'}
          </Button>
        </div>
      </div>

      {/* Compliance Frameworks Banner */}
      <Card className="p-5 border-border-subtle bg-canvas-secondary">
        <div className="flex items-start justify-between flex-wrap gap-4">
          <div className="space-y-1">
            <h3 className="font-semibold text-text-primary text-sm flex items-center gap-2">
              <Award className="w-4 h-4 text-aurora-cyan" />
              Auditable Compliance &amp; Framework Standards
            </h3>
            <p className="text-xs text-text-secondary max-w-2xl leading-relaxed">
              Every exported report includes full traceability: XGBoost prediction probabilities,
              TreeSHAP feature importance rankings, timestamped multi-agent execution traces, and
              host firewall containment records.
            </p>
          </div>

          <div className="flex items-center gap-2 font-mono text-xs">
            <span className="px-2.5 py-1 rounded bg-canvas-elevated border border-border-subtle text-text-secondary">
              MITRE ATT&amp;CK v14
            </span>
            <span className="px-2.5 py-1 rounded bg-canvas-elevated border border-border-subtle text-text-secondary">
              NIST SP 800-61
            </span>
            <span className="px-2.5 py-1 rounded bg-canvas-elevated border border-border-subtle text-text-secondary">
              CISA CPGs
            </span>
          </div>
        </div>
      </Card>

      {isError && (
        <Card className="p-4 border border-crimson-threat/40 bg-crimson-threat/5 flex items-center justify-between gap-4">
          <span className="text-xs text-crimson-threat flex items-center gap-2">
            <AlertCircle className="w-4 h-4" />
            {(error as Error)?.message || 'Unable to load incident reports.'}
          </span>
          <Button size="sm" variant="outline" onClick={() => refetch()}>Retry</Button>
        </Card>
      )}

      {/* Incident Reports Table */}
      <Card className="p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-border-subtle pb-3 mb-4">
          <div>
            <h2 className="text-sm font-semibold text-text-primary flex items-center gap-2">
              <FileCheck className="w-4 h-4 text-status-safe" />
              Incident Investigation Archive ({filteredIncidents.length})
            </h2>
            <p className="text-xs text-text-secondary mt-0.5">
              Select an incident to download its individual forensic PDF dossier
            </p>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-text-tertiary" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filter by IP, attack, ID..."
              className="w-full pl-8 pr-3 py-1.5 bg-canvas-primary border border-border-default rounded text-xs text-text-primary placeholder-text-tertiary focus:outline-none focus:border-aurora-cyan font-sans"
            />
          </div>
        </div>

        {isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead className="bg-canvas-elevated text-text-secondary border-b border-border-subtle">
                <tr>
                  <th className="py-2.5 px-3">Report ID</th>
                  <th className="py-2.5 px-3">Timestamp</th>
                  <th className="py-2.5 px-3">Attacker Host</th>
                  <th className="py-2.5 px-3">Classification</th>
                  <th className="py-2.5 px-3">Severity</th>
                  <th className="py-2.5 px-3">Mitigation</th>
                  <th className="py-2.5 px-3 text-right">PDF Dossier</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle font-sans">
                {filteredIncidents.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-text-tertiary font-mono">
                      No incident reports available. Run live monitoring, Virtual IoT Lab, or dataset replay to detect threats.
                    </td>
                  </tr>
                ) : (
                  filteredIncidents.map((inc) => (
                    <tr key={inc.id} className="hover:bg-canvas-hover/50 transition-colors">
                      <td className="py-3 px-3 font-mono font-bold text-text-primary">
                        #{inc.id}
                      </td>

                      <td className="py-3 px-3 font-mono text-text-secondary text-[11px]">
                        {new Date(inc.timestamp).toLocaleDateString()} {new Date(inc.timestamp).toLocaleTimeString()}
                      </td>

                      <td className="py-3 px-3 font-mono text-aurora-cyan font-semibold">
                        {inc.source_ip || 'Unknown'}
                      </td>

                      <td className="py-3 px-3 font-semibold text-crimson-threat">
                        {inc.attack_type}
                      </td>

                      <td className="py-3 px-3">
                        <Badge
                          variant={getSeverityVariant(inc.risk_label)}
                          className="text-[10px] uppercase font-mono"
                        >
                          {inc.risk_label}
                        </Badge>
                      </td>

                      <td className="py-3 px-3 font-mono text-[11px]">
                        {inc.mitigated ? (
                          <span className="text-status-safe font-bold flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Quarantined
                          </span>
                        ) : (
                          <span className="text-aurora-amber font-bold">Unmitigated</span>
                        )}
                      </td>

                      <td className="py-3 px-3 text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={downloadingId === inc.id}
                          onClick={() => handleDownloadIncidentReport(inc.id)}
                          icon={<Download className="w-3.5 h-3.5 text-aurora-cyan" />}
                        >
                          {downloadingId === inc.id ? 'Generating...' : 'Download PDF'}
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  )
}
export default ReportsPage
