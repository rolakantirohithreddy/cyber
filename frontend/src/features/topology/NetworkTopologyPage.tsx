import React, { useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Network,
  Camera,
  Thermometer,
  Zap,
  Router,
  Laptop,
  HelpCircle,
  ShieldCheck,
  Radio,
  Search,
  Filter,
  ZoomIn,
  ZoomOut,
  Maximize2,
  RefreshCw,
  ExternalLink,
  Cpu,
} from 'lucide-react'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { listDevicesApi, listRemoteNodesApi, pinDeviceApi, unpinDeviceApi } from '@/services/api/devices'
import { getMonitoringStatusApi } from '@/services/api/monitoring'
import type { DiscoveredDevice } from '@/services/api/types'

export const NetworkTopologyPage: React.FC = () => {
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const [selectedDevice, setSelectedDevice] = useState<DiscoveredDevice | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [filterType, setFilterType] = useState<string>('all')
  const [zoomLevel, setZoomLevel] = useState<number>(1)

  // 1. Devices list
  const { data: devices = [], isLoading, refetch, isFetching } = useQuery({
    queryKey: ['devices'],
    queryFn: () => listDevicesApi(false),
  })

  // 2. Monitoring Status
  const { data: monitoringStatus } = useQuery({
    queryKey: ['monitoring-status'],
    queryFn: getMonitoringStatusApi,
    refetchInterval: 8000,
  })

  // 3. Pin device mutation
  const pinMutation = useMutation({
    mutationFn: (device: DiscoveredDevice) =>
      pinDeviceApi({
        ip: device.ip,
        mac: device.mac,
        device_type: device.device_type,
        nickname: device.nickname,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['devices'] })
    },
  })

  // 4. Unpin mutation
  const unpinMutation = useMutation({
    mutationFn: (macOrIp: string) => unpinDeviceApi(macOrIp),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['devices'] })
    },
  })

  // Filter devices
  const filteredDevices = useMemo(() => {
    return devices.filter((d) => {
      const matchSearch =
        d.ip.toLowerCase().includes(searchQuery.toLowerCase()) ||
        d.mac.toLowerCase().includes(searchQuery.toLowerCase()) ||
        d.device_type.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (d.vendor || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (d.nickname || '').toLowerCase().includes(searchQuery.toLowerCase())

      const matchType = filterType === 'all' || d.device_type.toLowerCase() === filterType.toLowerCase()

      return matchSearch && matchType
    })
  }, [devices, searchQuery, filterType])

  const getDeviceIcon = (type: string, isGateway: boolean) => {
    if (isGateway) return Router
    const t = type.toLowerCase()
    if (t.includes('camera') || t.includes('webcam')) return Camera
    if (t.includes('temp') || t.includes('sensor')) return Thermometer
    if (t.includes('plug') || t.includes('socket')) return Zap
    if (t.includes('computer') || t.includes('laptop') || t.includes('desktop')) return Laptop
    return HelpCircle
  }

  const { data: remoteNodes = [] } = useQuery({
    queryKey: ['remote-nodes'],
    queryFn: listRemoteNodesApi,
    refetchInterval: 8000,
  })

  // Real gateway if discovered; otherwise local collector hub (never a fabricated 192.168.1.1 gateway)
  const discoveredGateway = devices.find((d) => d.is_gateway)
  const gateway: DiscoveredDevice = discoveredGateway || {
    ip: monitoringStatus?.host_ip || '127.0.0.1',
    mac: 'COLLECTOR-HOST',
    vendor: 'KRONOS Collector Node',
    device_type: 'Collector Node',
    confidence: 1.0,
    matched_signals: ['Local Host Interface'],
    is_gateway: false,
    is_pinned: false,
  }

  const remoteAsDevices: DiscoveredDevice[] = useMemo(() => {
    const out: DiscoveredDevice[] = []
    for (const node of remoteNodes) {
      out.push({
        ip: node.source_ip || node.pairing_code || 'Remote Station',
        mac: `REMOTE-${node.pairing_code || node.hostname}`,
        vendor: `Remote IoT Node (${node.hostname})`,
        device_type: 'Remote Station',
        nickname: `${node.hostname} (${node.devices?.length || 0} IoT)`,
        confidence: 1.0,
        matched_signals: [node.is_active ? 'Heartbeat Active' : 'Heartbeat Stale'],
        is_gateway: false,
        is_pinned: true,
      })
    }
    return out
  }, [remoteNodes])

  const peripheralDevices = useMemo(() => {
    const base = filteredDevices.filter((d) => !d.is_gateway && d.ip !== gateway.ip)
    return [...base, ...remoteAsDevices]
  }, [filteredDevices, gateway.ip, remoteAsDevices])

  return (
    <div className="flex flex-col h-[calc(100vh-7rem)] space-y-4 max-w-[1720px] mx-auto select-none">
      {/* Top Filter and Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg bg-canvas-primary border border-border-subtle">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <Network className="w-4 h-4 text-cyan-electric" />
            <h2 className="font-display text-sm font-semibold text-text-primary">
              Logical Network Topology
            </h2>
          </div>
          <span className="text-[11px] font-mono text-text-muted hidden sm:inline">
            ({filteredDevices.length} endpoints visualized)
          </span>
        </div>

        {/* Search & Filter */}
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-text-muted absolute left-2.5 top-2.5" />
            <input
              type="text"
              placeholder="Search IP, MAC, type..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-8 pr-3 py-1.5 bg-canvas-secondary border border-border-subtle rounded-md text-xs font-mono text-text-primary placeholder:text-text-muted focus:outline-none focus:border-cyan-electric"
            />
          </div>

          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="px-2.5 py-1.5 bg-canvas-secondary border border-border-subtle rounded-md text-xs font-mono text-text-primary focus:outline-none focus:border-cyan-electric"
          >
            <option value="all">All Types</option>
            <option value="camera">Cameras</option>
            <option value="sensor">Sensors</option>
            <option value="smart plug">Smart Plugs</option>
            <option value="gateway">Gateways</option>
          </select>

          {/* Zoom controls */}
          <div className="flex items-center gap-1 border border-border-subtle rounded-md bg-canvas-secondary p-0.5">
            <button
              onClick={() => setZoomLevel((z) => Math.min(1.6, z + 0.15))}
              className="p-1 text-text-muted hover:text-text-primary rounded"
              title="Zoom In"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setZoomLevel((z) => Math.max(0.6, z - 0.15))}
              className="p-1 text-text-muted hover:text-text-primary rounded"
              title="Zoom Out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setZoomLevel(1)}
              className="p-1 text-text-muted hover:text-text-primary rounded"
              title="Reset View"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => refetch()}
            isLoading={isFetching}
            leftIcon={<RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`} />}
          >
            Scan
          </Button>
        </div>
      </div>

      {/* Main Canvas + Right Inspector Split */}
      <div className="flex-1 flex gap-4 overflow-hidden">
        {/* Interactive SVG Canvas */}
        <div className="flex-1 bg-canvas-secondary rounded-xl border border-border-subtle relative overflow-hidden flex items-center justify-center shadow-inner">
          {/* Subtle grid background */}
          <div
            className="absolute inset-0 opacity-[0.04]"
            style={{
              backgroundImage: 'radial-gradient(#22D3EE 1px, transparent 1px)',
              backgroundSize: '28px 28px',
            }}
          />

          <div
            className="relative w-full h-full flex items-center justify-center transition-transform duration-200"
            style={{ transform: `scale(${zoomLevel})` }}
          >
            <svg viewBox="0 0 800 600" className="w-full h-full max-w-[900px] max-h-[650px]">
              <defs>
                <radialGradient id="gatewayGlow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#22D3EE" stopOpacity="0.3" />
                  <stop offset="100%" stopColor="#22D3EE" stopOpacity="0" />
                </radialGradient>
              </defs>

              {/* Topology Connecting Web Lines */}
              <g opacity="0.4">
                <circle cx="400" cy="300" r="180" stroke="#233444" strokeWidth="1" strokeDasharray="4 6" />
                <circle cx="400" cy="300" r="110" stroke="#233444" strokeWidth="1" strokeDasharray="3 3" />
              </g>

              {/* Radial Links from Central Gateway to Nodes */}
              {peripheralDevices.map((dev, i) => {
                const total = peripheralDevices.length || 1
                const angle = (i * 2 * Math.PI) / total - Math.PI / 2
                const radius = 180
                const x = 400 + radius * Math.cos(angle)
                const y = 300 + radius * Math.sin(angle)

                const isMonitored = monitoringStatus?.active && monitoringStatus.target_ip === dev.ip
                const isSelected = selectedDevice?.ip === dev.ip

                return (
                  <g key={`link-${dev.ip}`}>
                    <line
                      x1="400"
                      y1="300"
                      x2={x}
                      y2={y}
                      stroke={isMonitored ? '#22D3EE' : isSelected ? '#A78BFA' : '#233444'}
                      strokeWidth={isMonitored || isSelected ? 2 : 1}
                      strokeDasharray={isMonitored ? '6 4' : undefined}
                      className={isMonitored ? 'animate-pulse' : undefined}
                    />
                  </g>
                )
              })}

              {/* Central Gateway Node */}
              <g
                className="cursor-pointer"
                onClick={() => setSelectedDevice(gateway as DiscoveredDevice)}
              >
                <circle cx="400" cy="300" r="48" fill="url(#gatewayGlow)" />
                <circle
                  cx="400"
                  cy="300"
                  r="30"
                  fill="#101923"
                  stroke={selectedDevice?.is_gateway ? '#A78BFA' : '#22D3EE'}
                  strokeWidth="2.5"
                />
                <Router className="w-6 h-6 text-cyan-electric" x="388" y="288" />
                <text
                  x="400"
                  y="346"
                  fill="#E7EDF5"
                  fontSize="11"
                  fontFamily="Space Grotesk, sans-serif"
                  fontWeight="600"
                  textAnchor="middle"
                >
                  {discoveredGateway ? 'DISCOVERED GATEWAY' : 'KRONOS COLLECTOR'}
                </text>
                <text
                  x="400"
                  y="360"
                  fill="#64748B"
                  fontSize="9.5"
                  fontFamily="JetBrains Mono, monospace"
                  textAnchor="middle"
                >
                  {gateway.ip}
                </text>
              </g>

              {/* Peripheral IoT Device Nodes */}
              {peripheralDevices.map((dev, i) => {
                const total = peripheralDevices.length || 1
                const angle = (i * 2 * Math.PI) / total - Math.PI / 2
                const radius = 180
                const x = 400 + radius * Math.cos(angle)
                const y = 300 + radius * Math.sin(angle)

                const Icon = getDeviceIcon(dev.device_type, !!dev.is_gateway)
                const isSelected = selectedDevice?.ip === dev.ip
                const isMonitored = monitoringStatus?.active && monitoringStatus.target_ip === dev.ip

                return (
                  <g
                    key={`node-${dev.ip}`}
                    className="cursor-pointer group"
                    onClick={() => setSelectedDevice(dev)}
                  >
                    {/* Ring highlight when monitored */}
                    {isMonitored && (
                      <circle
                        cx={x}
                        cy={y}
                        r="28"
                        fill="none"
                        stroke="#22D3EE"
                        strokeWidth="1.5"
                        strokeDasharray="4 2"
                        className="animate-spin-slow origin-center"
                      />
                    )}

                    <circle
                      cx={x}
                      cy={y}
                      r="22"
                      fill="#101923"
                      stroke={isSelected ? '#A78BFA' : isMonitored ? '#22D3EE' : '#233444'}
                      strokeWidth={isSelected ? 2.5 : 1.5}
                      className="transition-all group-hover:stroke-cyan-electric"
                    />

                    <Icon
                      className={`w-5 h-5 ${
                        isSelected
                          ? 'text-violet-intelligence'
                          : isMonitored
                          ? 'text-cyan-electric'
                          : 'text-text-secondary'
                      }`}
                      x={x - 10}
                      y={y - 10}
                    />

                    {/* Trust Pin Indicator */}
                    {dev.is_pinned && (
                      <circle cx={x + 14} cy={y - 14} r="4" fill="#2DD4A0" stroke="#080D14" strokeWidth="1" />
                    )}

                    {/* Node Text Label */}
                    <text
                      x={x}
                      y={y + 34}
                      fill="#E7EDF5"
                      fontSize="10"
                      fontFamily="Space Grotesk, sans-serif"
                      fontWeight="600"
                      textAnchor="middle"
                    >
                      {dev.nickname || dev.device_type}
                    </text>
                    <text
                      x={x}
                      y={y + 46}
                      fill="#64748B"
                      fontSize="8.5"
                      fontFamily="JetBrains Mono, monospace"
                      textAnchor="middle"
                    >
                      {dev.ip}
                    </text>
                  </g>
                )
              })}
            </svg>
          </div>

          {/* Minimap Note */}
          <div className="absolute bottom-3 left-3 bg-canvas-primary/90 border border-border-subtle p-2 rounded text-[10px] font-mono text-text-muted">
            Logical topology mapped from discovered subnet ARP cache
          </div>
        </div>

        {/* Right Inspector Panel */}
        <div className="w-80 bg-canvas-primary border border-border-subtle rounded-xl flex flex-col p-4 shadow-panel overflow-y-auto">
          {selectedDevice ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-border-subtle">
                <div className="flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-cyan-electric" />
                  <h3 className="font-display text-sm font-semibold text-text-primary">
                    Device Inspector
                  </h3>
                </div>
                {selectedDevice.is_pinned && (
                  <Badge variant="emerald" dot={true}>
                    Trusted / Pinned
                  </Badge>
                )}
              </div>

              {/* Attributes */}
              <div className="space-y-2.5 text-xs font-mono">
                <div>
                  <span className="text-text-muted text-[10px] uppercase">Device Type</span>
                  <div className="text-text-primary font-semibold text-sm mt-0.5">
                    {selectedDevice.nickname || selectedDevice.device_type}
                  </div>
                </div>

                <div>
                  <span className="text-text-muted text-[10px] uppercase">IPv4 Address</span>
                  <div className="text-cyan-electric font-semibold">{selectedDevice.ip}</div>
                </div>

                <div>
                  <span className="text-text-muted text-[10px] uppercase">Physical MAC</span>
                  <div className="text-text-secondary">{selectedDevice.mac}</div>
                </div>

                <div>
                  <span className="text-text-muted text-[10px] uppercase">Vendor / OUI</span>
                  <div className="text-text-secondary">{selectedDevice.vendor || 'Unknown Hardware OUI'}</div>
                </div>

                <div>
                  <span className="text-text-muted text-[10px] uppercase">Classification Confidence</span>
                  <div className="text-emerald-signal font-bold">
                    {(((selectedDevice.confidence ?? 0.95)) * 100).toFixed(0)}% MATCH
                  </div>
                </div>

                {selectedDevice.matched_signals && selectedDevice.matched_signals.length > 0 && (
                  <div>
                    <span className="text-text-muted text-[10px] uppercase">Fingerprint Signals</span>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {selectedDevice.matched_signals.map((sig) => (
                        <span
                          key={sig}
                          className="px-1.5 py-0.5 rounded bg-canvas-secondary border border-border-subtle text-[10px] text-text-secondary"
                        >
                          {sig}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Operational Action Buttons */}
              <div className="pt-3 border-t border-border-subtle space-y-2">
                <Button
                  variant="primary"
                  size="sm"
                  className="w-full text-xs font-mono"
                  leftIcon={<Radio className="w-3.5 h-3.5" />}
                  onClick={() => navigate('/app/monitoring')}
                >
                  Monitor Live Traffic
                </Button>

                {selectedDevice.is_pinned ? (
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full text-xs font-mono text-crimson-threat border-crimson-threat/30"
                    onClick={() => unpinMutation.mutate(selectedDevice.mac || selectedDevice.ip)}
                    isLoading={unpinMutation.isPending}
                  >
                    Remove Trust Pin
                  </Button>
                ) : (
                  <Button
                    variant="secondary"
                    size="sm"
                    className="w-full text-xs font-mono"
                    leftIcon={<ShieldCheck className="w-3.5 h-3.5 text-emerald-signal" />}
                    onClick={() => pinMutation.mutate(selectedDevice)}
                    isLoading={pinMutation.isPending}
                  >
                    Confirm & Pin Device
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-center p-4 text-text-muted">
              <Network className="w-8 h-8 stroke-[1] text-text-muted/40 mb-2" />
              <p className="text-xs font-semibold text-text-secondary">No Endpoint Selected</p>
              <p className="text-[11px] text-text-muted mt-1 leading-relaxed">
                Click any device node or the central gateway to inspect hardware fingerprints and monitoring telemetry.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
