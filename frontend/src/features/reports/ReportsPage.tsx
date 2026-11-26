import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  FileText,
  Download,
  Search,
  ExternalLink,
  Calendar,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Skeleton } from '@/components/ui/Skeleton'
import {
  downloadIncidentPdfApi,
  downloadSessionSummaryPdfApi,
  listIncidentsApi,
} from '@/services/api/incidents'
import { useNotificationStore } from '@/stores/notificationStore'
import { formatPercent, formatTimestamp } from '@/utils/formatters'

export const ReportsPage: React.FC = () => {
  const navigate = useNavigate()
  const addToast = useNotificationStore((s) => s.addToast)
  const [search, setSearch] = useState('')
  const [severityFilter, setSeverityFilter] = useState('')
  const [sourceFilter, setSourceFilter] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [downloadingSession, setDownloadingSession] = useState(false)
  const [downloadingId, setDownloadingId] = useState<number | null>(null)

  const { data: incidents = [], isLoading } = useQuery({
    queryKey: ['incidents', 'reports', sourceFilter],
    queryFn: () => listIncidentsApi({ source: sourceFilter || undefined, limit: 150 }),
  })

  const filtered = incidents.filter((inc) => {
    if (severityFilter && inc.risk_label.toLowerCase() !== severityFilter.toLowerCase()) {
      return false
    }
    if (search.trim()) {
      const q = search.toLowerCase()
      const hit =
        inc.attack_type.toLowerCase().includes(q) ||
        (inc.source_ip || '').toLowerCase().includes(q) ||
        String(inc.id).includes(q)
      if (!hit) return false
    }
    if (dateFrom && inc.timestamp) {
      if (new Date(inc.timestamp) < new Date(dateFrom)) return false
    }
    if (dateTo && inc.timestamp) {
      const toEnd = new Date(dateTo)
      toEnd.setHours(23, 59, 59, 999)
      if (new Date(inc.timestamp) > toEnd) return false
    }
    return true
  })

  const handleSessionPdf = async () => {
    setDownloadingSession(true)
    try {
      const blob = await downloadSessionSummaryPdfApi()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `kronos_session_summary_${new Date().toISOString().slice(0, 10)}.pdf`
      a.click()
      URL.revokeObjectURL(url)
      addToast({ type: 'success', title: 'Session Report Downloaded', message: 'Full session PDF exported cleanly.' })
    } catch {
      addToast({ type: 'danger', title: 'Export Failed', message: 'Unable to export session summary PDF.' })
    } finally {
      setDownloadingSession(false)
    }
  }

  const handleIncidentPdf = async (id: number) => {
    setDownloadingId(id)
    try {
      const blob = await downloadIncidentPdfApi(id)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `kronos_incident_${id}.pdf`
      a.click()
      URL.revokeObjectURL(url)
      addToast({ type: 'success', title: 'Report Downloaded', message: `Saved PDF report for Incident #${id}.` })
    } catch {
      addToast({ type: 'danger', title: 'Export Failed', message: `Could not export Incident #${id}.` })
    } finally {
      setDownloadingId(null)
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex-wrap">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl prism-metric-violet text-white flex items-center justify-center">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <CardTitle>Security Incident Archive &amp; PDF Reports</CardTitle>
              <p className="text-xs text-text-secondary">
                Filter recorded incidents and generate audit-ready compliance PDFs.
              </p>
            </div>
          </div>

          <Button
            variant="primary"
            size="md"
            isLoading={downloadingSession}
            onClick={handleSessionPdf}
            leftIcon={<Download className="w-4 h-4" />}
          >
            Download Session Summary PDF
          </Button>
        </CardHeader>

        <CardContent className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <Input
            placeholder="Search type, IP or #ID..."
            leftIcon={<Search className="w-4 h-4" />}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            aria-label="Filter by severity"
            className="px-3.5 py-2.5 rounded-xl border border-border-subtle bg-canvas-secondary/60 text-sm text-text-primary"
          >
            <option value="">All Severities</option>
            <option value="Critical">Critical</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
          </select>
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            aria-label="Filter by detection origin"
            className="px-3.5 py-2.5 rounded-xl border border-border-subtle bg-canvas-secondary/60 text-sm text-text-primary"
          >
            <option value="">All Origins</option>
            <option value="live">Live Capture</option>
            <option value="virtual_lab">Virtual Camera Lab</option>
            <option value="pcap_analysis">PCAP Upload</option>
            <option value="dataset_replay">Dataset Replay</option>
            <option value="remote_iot">Remote IoT</option>
          </select>
          <Input
            type="date"
            aria-label="Start date"
            leftIcon={<Calendar className="w-4 h-4" />}
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
          />
          <Input
            type="date"
            aria-label="End date"
            leftIcon={<Calendar className="w-4 h-4" />}
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
          />
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0 overflow-x-auto">
          {isLoading ? (
            <div className="p-5 space-y-3">
              <Skeleton className="h-10" />
              <Skeleton className="h-10" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-8 text-center text-sm text-text-secondary">
              No incidents found matching those criteria.
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-border-subtle text-[11px] font-bold uppercase tracking-wider text-text-secondary">
                  <th className="py-3 px-5">Incident</th>
                  <th className="py-3 px-4">Origin</th>
                  <th className="py-3 px-4">Source IP</th>
                  <th className="py-3 px-4">Severity</th>
                  <th className="py-3 px-4">Confidence</th>
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-5 text-right">Exports</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {filtered.map((inc) => (
                  <tr key={inc.id} className="hover:bg-canvas-secondary/60">
                    <td className="py-3.5 px-5 font-display font-bold text-text-primary">
                      #{inc.id} {inc.attack_type}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-text-secondary">
                      {inc.source || inc.input_source || 'live'}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-text-secondary">
                      {inc.source_ip}
                    </td>
                    <td className="py-3.5 px-4">
                      <Badge variant="severity" severity={inc.risk_label} dot />
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs font-semibold">
                      {formatPercent(inc.confidence)}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-text-secondary whitespace-nowrap">
                      {formatTimestamp(inc.timestamp)}
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap space-x-2">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => navigate(`/app/incidents/${inc.id}`)}
                        leftIcon={<ExternalLink className="w-3.5 h-3.5" />}
                      >
                        Inspect
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        isLoading={downloadingId === inc.id}
                        onClick={() => handleIncidentPdf(inc.id)}
                        leftIcon={<Download className="w-3.5 h-3.5" />}
                      >
                        PDF
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
export default ReportsPage
