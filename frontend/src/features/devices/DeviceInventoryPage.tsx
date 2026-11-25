import React, { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import {
  Server,
  RefreshCw,
  Search,
  Filter,
  Pin,
  PinOff,
  Radio,
  Eye,
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Laptop,
  Camera,
  Cpu,
  Zap,
  Network,
  Copy,
  Check,
  LayoutGrid,
  Table as TableIcon,
  ChevronRight,
  SlidersHorizontal,
} from 'lucide-react'
import {
  listDevicesApi,
  pinDeviceApi,
  unpinDeviceApi,
  createPairingCodeApi,
  getPairingStatusApi,
  type PairingCodeResponse,
  type PairingStatusResponse,
} from '@/services/api/devices'
import type { DiscoveredDevice, PinDeviceRequest } from '@/services/api/types'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { Skeleton } from '@/components/ui/Skeleton'
import { EmptyState } from '@/components/ui/EmptyState'
import { cn } from '@/utils/cn'
import { formatTimeAgo } from '@/utils/formatters'
import { useNotificationStore } from '@/stores/notificationStore'

export const DeviceInventoryPage: React.FC = () => {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { addToast } = useNotificationStore()

  // State
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('table')
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [typeFilter, setTypeFilter] = useState<string>('all')
  const [pinnedFilter, setPinnedFilter] = useState<string>('all')
  const [selectedDevice, setSelectedDevice] = useState<DiscoveredDevice | null>(null)
  const [isPinModalOpen, setIsPinModalOpen] = useState(false)
  const [copiedMac, setCopiedMac] = useState<string | null>(null)

  // Remote IoT Pairing State
  const [isPairingModalOpen, setIsPairingModalOpen] = useState(false)
  const [pairingData, setPairingData] = useState<PairingCodeResponse | null>(null)
  const [pairingStatus, setPairingStatus] = useState<PairingStatusResponse | null>(null)
  const [isGeneratingPairing, setIsGeneratingPairing] = useState(false)

  const handleOpenPairingModal = async () => {
    setIsPairingModalOpen(true)
    setIsGeneratingPairing(true)
    try {
      const codeRes = await createPairingCodeApi('Remote IoT Station')
      setPairingData(codeRes)
      setPairingStatus({
        code: codeRes.pairing_code,
        status: 'pending',
        label: 'Remote IoT Station',
        expires_in_seconds: codeRes.expires_in_seconds,
      })
    } catch (err: any) {
      addToast({
        title: 'Pairing Initialization Failed',
        message: err.message || 'Could not generate pairing code.',
        type: 'danger',
      })
    } finally {
      setIsGeneratingPairing(false)
    }
  }

  // Poll pairing status while modal is open and pending
  React.useEffect(() => {
    if (!isPairingModalOpen || !pairingData || pairingStatus?.status === 'paired') return
    const interval = setInterval(async () => {
      try {
        const res = await getPairingStatusApi(pairingData.pairing_code)
        setPairingStatus(res)
        if (res.status === 'paired') {
          addToast({
            title: 'Remote IoT Node Paired!',
            message: `Node ${res.node_info?.hostname || 'Remote Station'} connected successfully.`,
            type: 'success',
          })
          queryClient.invalidateQueries({ queryKey: ['devices'] })
        }
      } catch {}
    }, 3000)
    return () => clearInterval(interval)
  }, [isPairingModalOpen, pairingData, pairingStatus?.status])

  // Pin Form State
  const [pinForm, setPinForm] = useState<PinDeviceRequest>({
    ip: '',
    mac: '',
    ip_address: '',
    mac_address: '',
    hostname: '',
    nickname: '',
    device_type: 'iot_device',
    notes: '',
  })

  // Queries
  const {
    data: devices = [],
    isLoading,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ['devices'],
    queryFn: () => listDevicesApi(false),
    refetchInterval: 15000,
  })

  // Mutations
  const pinMutation = useMutation({
    mutationFn: (req: PinDeviceRequest) => pinDeviceApi({
      ip: req.ip || req.ip_address || '',
      mac: req.mac || req.mac_address || '',
      device_type: req.device_type,
      nickname: req.nickname || req.hostname || null,
      notes: req.notes,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['devices'] })
      addToast({
        title: 'Device Pinned',
        message: `Device ${pinForm.ip || pinForm.ip_address} has been pinned to the authorized registry.`,
        type: 'success',
      })
      setIsPinModalOpen(false)
    },
    onError: (err: any) => {
      addToast({
        title: 'Pinning Failed',
        message: err.message || 'Could not pin device.',
        type: 'danger',
      })
    },
  })

  const unpinMutation = useMutation({
    mutationFn: (macOrIp: string) => unpinDeviceApi(macOrIp),
    onSuccess: (_, macOrIp) => {
      queryClient.invalidateQueries({ queryKey: ['devices'] })
      addToast({
        title: 'Device Unpinned',
        message: `Device identifier ${macOrIp} unpinned.`,
        type: 'info',
      })
    },
    onError: (err: any) => {
      addToast({
        title: 'Unpinning Failed',
        message: err.message || 'Could not unpin device.',
        type: 'danger',
      })
    },
  })

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text)
    setCopiedMac(text)
    setTimeout(() => setCopiedMac(null), 2000)
  }

  const handleOpenPinModal = (device: DiscoveredDevice) => {
    setSelectedDevice(device)
    setPinForm({
      ip: device.ip || device.ip_address || '',
      mac: device.mac || device.mac_address || '',
      ip_address: device.ip || device.ip_address || '',
      mac_address: device.mac || device.mac_address || '',
      hostname: device.hostname || '',
      nickname: device.nickname || device.hostname || '',
      device_type: device.device_type || 'iot_device',
      notes: device.notes || '',
    })
    setIsPinModalOpen(true)
  }

  // Filtered devices
  const filteredDevices = devices.map((d) => ({
    ...d,
    ip_address: d.ip || d.ip_address || '',
    mac_address: d.mac || d.mac_address || '',
    status: d.status || (d.is_pinned ? 'online' : 'online'),
  })).filter((d) => {
    const matchesSearch =
      d.ip_address.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (d.mac_address && d.mac_address.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (d.hostname && d.hostname.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (d.vendor && d.vendor.toLowerCase().includes(searchTerm.toLowerCase()))

    const matchesStatus =
      statusFilter === 'all' || d.status.toLowerCase() === statusFilter.toLowerCase()

    const matchesType =
      typeFilter === 'all' ||
      (d.device_type && d.device_type.toLowerCase() === typeFilter.toLowerCase())

    const matchesPinned =
      pinnedFilter === 'all' ||
      (pinnedFilter === 'pinned' && d.is_pinned) ||
      (pinnedFilter === 'unpinned' && !d.is_pinned)

    return matchesSearch && matchesStatus && matchesType && matchesPinned
  })

  // Metrics
  const totalCount = devices.length
  const onlineCount = devices.filter((d) => d.status === 'online').length
  const quarantinedCount = devices.filter((d) => d.status === 'quarantined').length
  const pinnedCount = devices.filter((d) => d.is_pinned).length

  const getDeviceIcon = (type?: string | null) => {
    switch (type?.toLowerCase()) {
      case 'camera':
      case 'ip_camera':
        return <Camera className="w-4 h-4 text-cyan-400" />
      case 'smart_plug':
      case 'plug':
        return <Zap className="w-4 h-4 text-amber-400" />
      case 'sensor':
        return <Cpu className="w-4 h-4 text-emerald-400" />
      case 'gateway':
      case 'router':
        return <Network className="w-4 h-4 text-aurora-violet" />
      default:
        return <Laptop className="w-4 h-4 text-text-secondary" />
    }
  }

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
            <span className="text-xs text-text-secondary">Registry</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-text-primary font-display flex items-center gap-3">
            <Server className="w-6 h-6 text-aurora-cyan" />
            Device Inventory & Trust Registry
          </h1>
          <p className="text-sm text-text-secondary mt-1">
            Real-time discovered IoT network nodes, trust pinning, and state verification
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Button
            variant="secondary"
            onClick={() => listDevicesApi(true).then(() => refetch())}
            disabled={isFetching}
            icon={<RefreshCw className={cn('w-4 h-4', isFetching && 'animate-spin')} />}
          >
            {isFetching ? 'Scanning...' : 'Discovery Scan'}
          </Button>
          <Button
            variant="outline"
            onClick={handleOpenPairingModal}
            icon={<Radio className="w-4 h-4 text-cyan-electric" />}
            className="border-cyan-electric/40 hover:border-cyan-electric text-cyan-electric text-xs font-mono"
          >
            Connect Remote IoT
          </Button>
          <Button
            variant="outline"
            onClick={() => navigate('/app/topology')}
            icon={<Network className="w-4 h-4" />}
          >
            Topology Map
          </Button>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="p-4 border-l-4 border-l-cyan-500">
          <div className="text-xs font-mono text-text-secondary uppercase tracking-wider">
            Total Discovered
          </div>
          <div className="text-2xl font-bold font-mono text-text-primary mt-1 tabular-nums">
            {totalCount}
          </div>
          <div className="text-xs text-text-tertiary mt-1">Active network nodes</div>
        </Card>

        <Card className="p-4 border-l-4 border-l-emerald-500">
          <div className="text-xs font-mono text-text-secondary uppercase tracking-wider">
            Online & Verified
          </div>
          <div className="text-2xl font-bold font-mono text-status-safe mt-1 tabular-nums">
            {onlineCount}
          </div>
          <div className="text-xs text-text-tertiary mt-1">Responding to ARP / ICMP</div>
        </Card>

        <Card className="p-4 border-l-4 border-l-amber-500">
          <div className="text-xs font-mono text-text-secondary uppercase tracking-wider">
            Pinned / Trusted
          </div>
          <div className="text-2xl font-bold font-mono text-aurora-amber mt-1 tabular-nums">
            {pinnedCount}
          </div>
          <div className="text-xs text-text-tertiary mt-1">Locked MAC/IP pairs</div>
        </Card>

        <Card className="p-4 border-l-4 border-l-rose-500">
          <div className="text-xs font-mono text-text-secondary uppercase tracking-wider">
            Quarantined
          </div>
          <div className="text-2xl font-bold font-mono text-crimson-threat mt-1 tabular-nums">
            {quarantinedCount}
          </div>
          <div className="text-xs text-text-tertiary mt-1">Under mitigation isolation</div>
        </Card>
      </div>

      {/* Control Bar: Search & Filters */}
      <Card className="p-4">
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
          {/* Search */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-text-tertiary" />
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filter by IP, MAC address, hostname, or vendor..."
              className="pl-9"
            />
          </div>

          {/* Filter Pills */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 text-xs text-text-secondary mr-1">
              <Filter className="w-3.5 h-3.5" />
              <span>Filters:</span>
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="bg-canvas-elevated border border-border-default rounded-lg text-xs px-2.5 py-1.5 text-text-primary focus:outline-none focus:border-aurora-cyan"
            >
              <option value="all">Status: All</option>
              <option value="online">Online</option>
              <option value="offline">Offline</option>
              <option value="suspected">Suspected</option>
              <option value="quarantined">Quarantined</option>
            </select>

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="bg-canvas-elevated border border-border-default rounded-lg text-xs px-2.5 py-1.5 text-text-primary focus:outline-none focus:border-aurora-cyan"
            >
              <option value="all">Type: All</option>
              <option value="camera">IP Camera</option>
              <option value="plug">Smart Plug</option>
              <option value="sensor">Sensor</option>
              <option value="gateway">Gateway</option>
              <option value="iot_device">Generic IoT</option>
            </select>

            <select
              value={pinnedFilter}
              onChange={(e) => setPinnedFilter(e.target.value)}
              className="bg-canvas-elevated border border-border-default rounded-lg text-xs px-2.5 py-1.5 text-text-primary focus:outline-none focus:border-aurora-cyan"
            >
              <option value="all">Trust: All</option>
              <option value="pinned">Pinned Only</option>
              <option value="unpinned">Unpinned Only</option>
            </select>

            <div className="border-l border-border-subtle h-6 mx-1" />

            {/* View Mode Toggle */}
            <div className="flex items-center bg-canvas-elevated rounded-lg p-0.5 border border-border-subtle">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={cn(
                  'p-1.5 rounded text-xs transition-colors',
                  viewMode === 'table'
                    ? 'bg-aurora-cyan/15 text-aurora-cyan'
                    : 'text-text-secondary hover:text-text-primary'
                )}
                title="Table view"
              >
                <TableIcon className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={cn(
                  'p-1.5 rounded text-xs transition-colors',
                  viewMode === 'grid'
                    ? 'bg-aurora-cyan/15 text-aurora-cyan'
                    : 'text-text-secondary hover:text-text-primary'
                )}
                title="Grid view"
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </Card>

      {/* Content Area */}
      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : filteredDevices.length === 0 ? (
        <EmptyState
          icon={Server}
          title="No Devices Found"
          description={
            searchTerm || statusFilter !== 'all' || typeFilter !== 'all' || pinnedFilter !== 'all'
              ? 'No devices matched the active query filters. Try resetting the search or filters.'
              : 'No network devices have been discovered yet. Trigger a discovery scan or ensure the backend has network access.'
          }
          action={
            <Button
              variant="outline"
              onClick={() => {
                setSearchTerm('')
                setStatusFilter('all')
                setTypeFilter('all')
                setPinnedFilter('all')
              }}
            >
              Reset Filters
            </Button>
          }
        />
      ) : viewMode === 'table' ? (
        /* TABLE VIEW */
        <Card className="overflow-hidden border-border-subtle">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-canvas-elevated text-text-secondary font-mono border-b border-border-subtle">
                <tr>
                  <th className="py-3 px-4">Node / Identity</th>
                  <th className="py-3 px-4">IP Address</th>
                  <th className="py-3 px-4">MAC Address</th>
                  <th className="py-3 px-4">Vendor / Type</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Trust Status</th>
                  <th className="py-3 px-4">Last Seen</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle font-sans">
                {filteredDevices.map((device) => {
                  const isOnline = device.status === 'online'
                  const isQuarantined = device.status === 'quarantined'
                  const isSuspected = device.status === 'suspected'

                  return (
                    <tr
                      key={device.mac_address || device.ip_address}
                      className="hover:bg-canvas-hover/50 transition-colors group"
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded bg-canvas-elevated flex items-center justify-center shrink-0 border border-border-subtle">
                            {getDeviceIcon(device.device_type)}
                          </div>
                          <div>
                            <div className="font-semibold text-text-primary">
                              {device.hostname || 'Unnamed Host'}
                            </div>
                            <div className="text-[11px] text-text-tertiary font-mono">
                              {device.device_type || 'Unknown Type'}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-4 font-mono font-medium text-text-primary">
                        {device.ip_address}
                      </td>

                      <td className="py-3 px-4 font-mono text-text-secondary">
                        <div className="flex items-center gap-1.5">
                          <span>{device.mac_address || '—'}</span>
                          {device.mac_address && (
                            <button
                              type="button"
                              onClick={() => handleCopy(device.mac_address!)}
                              className="text-text-tertiary hover:text-text-primary opacity-0 group-hover:opacity-100 transition-opacity"
                              title="Copy MAC"
                            >
                              {copiedMac === device.mac_address ? (
                                <Check className="w-3.5 h-3.5 text-status-safe" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <div className="text-text-secondary">{device.vendor || 'Generic'}</div>
                      </td>

                      <td className="py-3 px-4">
                        <Badge
                          variant={
                            isOnline
                              ? 'success'
                              : isQuarantined
                              ? 'danger'
                              : isSuspected
                              ? 'warning'
                              : 'neutral'
                          }
                          className="capitalize"
                        >
                          {device.status}
                        </Badge>
                      </td>

                      <td className="py-3 px-4">
                        {device.is_pinned ? (
                          <div className="flex items-center gap-1 text-status-safe font-mono text-[11px]">
                            <Pin className="w-3.5 h-3.5 fill-emerald-400" />
                            <span>Pinned</span>
                          </div>
                        ) : (
                          <span className="text-text-tertiary font-mono text-[11px]">Dynamic</span>
                        )}
                      </td>

                      <td className="py-3 px-4 font-mono text-text-tertiary text-[11px]">
                        {device.last_seen ? formatTimeAgo(device.last_seen) : 'Unknown'}
                      </td>

                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              navigate(`/app/monitoring?target=${encodeURIComponent(device.ip_address)}`)
                            }
                            title="Monitor live traffic"
                          >
                            <Radio className="w-3.5 h-3.5 text-aurora-cyan" />
                          </Button>

                          {device.is_pinned ? (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() =>
                                unpinMutation.mutate(device.mac_address || device.ip_address)
                              }
                              title="Unpin device"
                              disabled={unpinMutation.isPending}
                            >
                              <PinOff className="w-3.5 h-3.5 text-aurora-amber" />
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => handleOpenPinModal(device)}
                              title="Pin / Trust device"
                            >
                              <Pin className="w-3.5 h-3.5 text-text-secondary hover:text-status-safe" />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        /* GRID VIEW */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredDevices.map((device) => {
            const isOnline = device.status === 'online'
            const isQuarantined = device.status === 'quarantined'
            const isSuspected = device.status === 'suspected'

            return (
              <Card
                key={device.mac_address || device.ip_address}
                className="p-5 flex flex-col justify-between hover:border-border-strong transition-all group"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-canvas-elevated flex items-center justify-center border border-border-subtle">
                        {getDeviceIcon(device.device_type)}
                      </div>
                      <div>
                        <h3 className="font-semibold text-text-primary text-sm">
                          {device.hostname || 'Unnamed Host'}
                        </h3>
                        <p className="font-mono text-xs text-aurora-cyan font-medium">
                          {device.ip_address}
                        </p>
                      </div>
                    </div>

                    <Badge
                      variant={
                        isOnline
                          ? 'success'
                          : isQuarantined
                          ? 'danger'
                          : isSuspected
                          ? 'warning'
                          : 'neutral'
                      }
                      className="capitalize text-[11px]"
                    >
                      {device.status}
                    </Badge>
                  </div>

                  <div className="mt-4 pt-3 border-t border-border-subtle space-y-2 text-xs">
                    <div className="flex items-center justify-between font-mono">
                      <span className="text-text-tertiary">MAC Address:</span>
                      <span className="text-text-primary">{device.mac_address || '—'}</span>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-text-tertiary">Vendor:</span>
                      <span className="text-text-secondary truncate max-w-[160px]">
                        {device.vendor || 'Generic / Unknown'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between font-mono">
                      <span className="text-text-tertiary">Trust State:</span>
                      {device.is_pinned ? (
                        <span className="text-status-safe flex items-center gap-1 font-semibold">
                          <Pin className="w-3 h-3 fill-emerald-400" /> Pinned
                        </span>
                      ) : (
                        <span className="text-text-tertiary">Dynamic</span>
                      )}
                    </div>

                    <div className="flex items-center justify-between font-mono text-[11px]">
                      <span className="text-text-tertiary">Last Seen:</span>
                      <span className="text-text-secondary">
                        {device.last_seen ? formatTimeAgo(device.last_seen) : 'Unknown'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-5 pt-3 border-t border-border-subtle flex items-center justify-between gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    className="flex-1 text-xs"
                    onClick={() =>
                      navigate(`/app/monitoring?target=${encodeURIComponent(device.ip_address)}`)
                    }
                    icon={<Radio className="w-3.5 h-3.5 text-aurora-cyan" />}
                  >
                    Live Sniff
                  </Button>

                  {device.is_pinned ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => unpinMutation.mutate(device.mac_address || device.ip_address)}
                      disabled={unpinMutation.isPending}
                      icon={<PinOff className="w-3.5 h-3.5 text-aurora-amber" />}
                    >
                      Unpin
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleOpenPinModal(device)}
                      icon={<Pin className="w-3.5 h-3.5 text-text-secondary" />}
                    >
                      Pin
                    </Button>
                  )}
                </div>
              </Card>
            )
          })}
        </div>
      )}

      {/* Pin / Trust Modal */}
      <Modal
        isOpen={isPinModalOpen}
        onClose={() => setIsPinModalOpen(false)}
        title="Pin Device to Trust Registry"
        description="Pinning locks this device's MAC-IP pairing and assigns trust authorization for network monitoring."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault()
            pinMutation.mutate(pinForm)
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-xs font-mono text-text-secondary uppercase tracking-wider mb-1">
              IP Address
            </label>
            <Input
              value={pinForm.ip_address}
              onChange={(e) => setPinForm({ ...pinForm, ip_address: e.target.value })}
              required
              className="font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-mono text-text-secondary uppercase tracking-wider mb-1">
              MAC Address
            </label>
            <Input
              value={pinForm.mac_address}
              onChange={(e) => setPinForm({ ...pinForm, mac_address: e.target.value })}
              className="font-mono"
              placeholder="e.g. 00:1A:2B:3C:4D:5E"
            />
          </div>

          <div>
            <label className="block text-xs font-mono text-text-secondary uppercase tracking-wider mb-1">
              Device Name / Hostname
            </label>
            <Input
              value={pinForm.hostname}
              onChange={(e) => setPinForm({ ...pinForm, hostname: e.target.value })}
              placeholder="e.g. Lab_IP_Camera_01"
            />
          </div>

          <div>
            <label className="block text-xs font-mono text-text-secondary uppercase tracking-wider mb-1">
              Device Type
            </label>
            <select
              value={pinForm.device_type}
              onChange={(e) => setPinForm({ ...pinForm, device_type: e.target.value })}
              className="w-full bg-canvas-primary border border-border-default rounded-lg text-sm px-3 py-2 text-text-primary focus:outline-none focus:border-aurora-cyan"
            >
              <option value="camera">IP Camera</option>
              <option value="smart_plug">Smart Plug</option>
              <option value="sensor">IoT Sensor Node</option>
              <option value="gateway">Gateway / Router</option>
              <option value="workstation">Analyst Workstation</option>
              <option value="iot_device">Generic IoT Device</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-mono text-text-secondary uppercase tracking-wider mb-1">
              Security Notes / Authorization Justification
            </label>
            <textarea
              value={pinForm.notes}
              onChange={(e) => setPinForm({ ...pinForm, notes: e.target.value })}
              rows={3}
              placeholder="Authorized device for laboratory evaluation..."
              className="w-full bg-canvas-primary border border-border-default rounded-lg text-sm px-3 py-2 text-text-primary focus:outline-none focus:border-aurora-cyan resize-none"
            />
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-border-subtle">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setIsPinModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={pinMutation.isPending}
              icon={<Pin className="w-4 h-4" />}
            >
              {pinMutation.isPending ? 'Pinning...' : 'Confirm Trust Pin'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Remote IoT Node Pairing Modal */}
      <Modal
        isOpen={isPairingModalOpen}
        onClose={() => setIsPairingModalOpen(false)}
        title="Connect Remote IoT Station (Laptop B / External Node)"
        size="lg"
      >
        <div className="space-y-5">
          <p className="text-xs text-text-secondary leading-relaxed">
            Link an external laptop or remote IoT station running the <code className="text-cyan-electric font-mono">remote_iot_lab/</code> package to stream live telemetry and attack simulations into KRONOS without physical hardware.
          </p>

          {isGeneratingPairing ? (
            <div className="text-center py-8 font-mono text-xs text-text-muted">
              Generating cryptographic pairing token...
            </div>
          ) : pairingData ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl border border-cyan-electric/40 bg-cyan-electric/5 text-center space-y-2">
                <span className="text-[11px] font-mono uppercase tracking-wider text-text-muted">
                  One-Time Device Pairing Code
                </span>
                <div className="text-3xl font-extrabold font-mono tracking-widest text-cyan-electric select-all">
                  {pairingData.pairing_code}
                </div>
                <div className="text-xs text-text-muted font-mono">
                  Expires in {Math.floor(pairingData.expires_in_seconds / 60)} minutes
                </div>
              </div>

              {/* Status Indicator */}
              <div className="p-3 rounded-lg border border-border-subtle bg-canvas-secondary flex items-center justify-between text-xs font-mono">
                <span className="text-text-muted">Pairing Status:</span>
                {pairingStatus?.status === 'paired' ? (
                  <span className="text-emerald-signal font-bold flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    PAIRED — {pairingStatus.node_info?.hostname || 'Remote Node'} Active
                  </span>
                ) : (
                  <span className="text-amber-warning font-bold flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-amber-warning animate-ping" />
                    WAITING FOR REMOTE AGENT...
                  </span>
                )}
              </div>

              {/* Setup Instructions for Laptop B */}
              <div className="p-3.5 rounded-lg border border-border-subtle bg-canvas-primary space-y-2 text-xs font-mono">
                <div className="text-text-primary font-bold">Terminal Command (Laptop B):</div>
                <div className="p-2.5 rounded bg-canvas-secondary text-cyan-electric select-all text-[11px] overflow-x-auto">
                  ./start.ps1 -PairingCode {pairingData.pairing_code} -ServerHost {window.location.hostname || '127.0.0.1'}
                </div>
                <p className="text-[11px] text-text-muted">
                  The remote agent will register simulated IoT devices (IP Camera, Smart Plug, Sensor) and start streaming verified telemetry.
                </p>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setIsPairingModalOpen(false)}
                >
                  {pairingStatus?.status === 'paired' ? 'Done' : 'Close & Wait in Background'}
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      </Modal>
    </div>
  )
}
export default DeviceInventoryPage