import React from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ShieldCheck, Camera, Router, Laptop, Globe, Server } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { listDevicesApi, listRemoteNodesApi } from '@/services/api/devices'
import { listIncidentsApi } from '@/services/api/incidents'

export const NetworkTopologyPage: React.FC = () => {
  const navigate = useNavigate()

  const { data: devices = [] } = useQuery({
    queryKey: ['devices'],
    queryFn: () => listDevicesApi(false),
  })

  const { data: remoteNodes = [] } = useQuery({
    queryKey: ['remote-nodes'],
    queryFn: listRemoteNodesApi,
  })

  const { data: incidents = [] } = useQuery({
    queryKey: ['incidents', 'topology'],
    queryFn: () => listIncidentsApi({ limit: 40 }),
  })

  const incidentByIp = new Map<string, number>()
  incidents.forEach((inc) => {
    const ip = (inc.source_ip || '').split(' ')[0]
    incidentByIp.set(ip, (incidentByIp.get(ip) || 0) + 1)
  })

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Connected Infrastructure Map</CardTitle>
            <p className="text-xs text-text-secondary mt-0.5">
              Visually separates discovered LAN endpoints, paired remote stations, and alert counts by IP.
            </p>
          </div>
          <Badge variant="violet">
            {devices.length} Local • {remoteNodes.length} Remote
          </Badge>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Core Gateway / KRONOS Engine Hub */}
          <div className="flex flex-col items-center justify-center py-6 px-4 rounded-[22px] bg-canvas-secondary/80 border border-border-subtle">
            <div className="px-6 py-4 rounded-2xl prism-banner-violet text-white flex items-center gap-3 shadow-prism-violet">
              <ShieldCheck className="w-6 h-6" />
              <div>
                <p className="font-display text-sm font-extrabold">KRONOS PRISM Core Observer</p>
                <p className="text-xs text-white/85">Two-Stage ML + TreeSHAP Inspection Plane</p>
              </div>
            </div>

            <div className="h-8 w-0.5 bg-border-strong my-1" />

            <div className="w-full grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2">
              {/* LAN Column */}
              <div className="rounded-2xl bg-canvas-primary border border-border-subtle p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-violet-intelligence">
                    <Router className="w-4 h-4" />
                    Local Network Devices ({devices.length})
                  </span>
                  <Badge variant="emerald">Discovered</Badge>
                </div>

                {devices.length === 0 ? (
                  <p className="text-xs text-text-secondary py-6 text-center">
                    No local ARP neighbors currently discovered.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {devices.map((d) => {
                      const hits = incidentByIp.get(d.ip) || 0
                      const Icon = d.device_type.toLowerCase().includes('cam')
                        ? Camera
                        : d.is_gateway
                        ? Router
                        : Laptop
                      return (
                        <button
                          key={`${d.ip}-${d.mac}`}
                          type="button"
                          onClick={() =>
                            navigate(`/app/monitoring?target=${encodeURIComponent(d.ip)}`)
                          }
                          className="p-3 rounded-xl bg-canvas-secondary hover:bg-canvas-elevated border border-border-subtle text-left transition-colors flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Icon className="w-4 h-4 text-violet-intelligence shrink-0" />
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-text-primary truncate">
                                {d.nickname || d.hostname || d.device_type}
                              </p>
                              <p className="text-[11px] font-mono text-text-secondary truncate">
                                {d.ip}
                              </p>
                            </div>
                          </div>
                          {hits > 0 && <Badge variant="danger">{hits}</Badge>}
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>

              {/* Remote Telemetry Stations Column */}
              <div className="rounded-2xl bg-canvas-primary border border-border-subtle p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-prism-blue">
                    <Globe className="w-4 h-4" />
                    Remote Telemetry Nodes ({remoteNodes.length})
                  </span>
                  <Badge variant="info">Paired</Badge>
                </div>

                {remoteNodes.length === 0 ? (
                  <p className="text-xs text-text-secondary py-6 text-center">
                    No remote IoT station currently paired. Use “Connect Device” to link one.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {remoteNodes.map((n: any, idx: number) => (
                      <div
                        key={n.node_id || idx}
                        className="p-3 rounded-xl bg-canvas-secondary border border-border-subtle flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Server className="w-4 h-4 text-prism-mint shrink-0" />
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-text-primary truncate">
                              {n.label || n.hostname || 'Remote Node'}
                            </p>
                            <p className="text-[11px] font-mono text-text-secondary truncate">
                              {n.ip || 'Paired telemetry stream'}
                            </p>
                          </div>
                        </div>
                        <Badge variant={n.monitoring_enabled ? 'emerald' : 'default'}>
                          {n.monitoring_enabled ? 'Active' : 'Standby'}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
