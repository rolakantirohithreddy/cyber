import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Pin,
  PinOff,
  Radio,
  RefreshCw,
  Search,
  Laptop,
  Camera,
  Router,
  Cpu,
  Wifi,
  Edit3,
  PowerOff,
  Check,
  X,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Skeleton } from '@/components/ui/Skeleton'
import {
  disconnectRemoteNodeApi,
  listDevicesApi,
  listRemoteNodesApi,
  pinDeviceApi,
  toggleRemoteNodeMonitoringApi,
  unpinDeviceApi,
  updateTrustedDeviceApi,
} from '@/services/api/devices'
import { useNotificationStore } from '@/stores/notificationStore'
import type { DiscoveredDevice } from '@/services/api/types'

const DEVICE_TYPES = ['IP Camera', 'Gateway / Router', 'IoT Sensor', 'Smart Plug', 'Workstation', 'Mobile / Phone', 'Unknown Device']

function DeviceTypeIcon({ type }: { type: string }) {
  const t = (type || '').toLowerCase()
  if (t.includes('cam')) return <Camera className="w-5 h-5" />
  if (t.includes('router') || t.includes('gateway')) return <Router className="w-5 h-5" />
  if (t.includes('sensor') || t.includes('plug')) return <Cpu className="w-5 h-5" />
  return <Laptop className="w-5 h-5" />
}

export const DeviceInventoryPage: React.FC = () => {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const addToast = useNotificationStore((s) => s.addToast)
  const [search, setSearch] = useState('')
  const [editingKey, setEditingKey] = useState<string | null>(null)
  const [editNickname, setEditNickname] = useState('')
  const [editType, setEditType] = useState('IP Camera')

  const { data: devices = [], isLoading, refetch, isFetching } = useQuery({
    queryKey: ['devices'],
    queryFn: () => listDevicesApi(false),
    refetchInterval: 20000,
  })

  const { data: remoteNodes = [] } = useQuery({
    queryKey: ['remote-nodes'],
    queryFn: listRemoteNodesApi,
    refetchInterval: 15000,
  })

  const refreshScanMutation = useMutation({
    mutationFn: () => listDevicesApi(true),
    onSuccess: (updated) => {
      queryClient.setQueryData(['devices'], updated)
      addToast({ type: 'success', title: 'LAN scan completed', message: `Found ${updated.length} network devices.` })
    },
    onError: () => {
      addToast({ type: 'danger', title: 'LAN scan failed', message: 'Check capture privileges or subnet reachability.' })
    },
  })

  const pinMutation = useMutation({
    mutationFn: (dev: DiscoveredDevice) =>
      pinDeviceApi({
        ip: dev.ip,
        mac: dev.mac,
        device_type: dev.device_type || 'Unknown Device',
        nickname: dev.nickname || dev.hostname || null,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['devices'] })
      addToast({ type: 'success', title: 'Device trusted', message: 'Pinned to your trusted hardware inventory.' })
    },
  })

  const unpinMutation = useMutation({
    mutationFn: (target: string) => unpinDeviceApi(target),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['devices'] })
      addToast({ type: 'info', title: 'Device unpinned', message: 'Removed from pinned trusted devices.' })
    },
  })

  const updateTrustedMutation = useMutation({
    mutationFn: ({ target, nickname, device_type }: { target: string; nickname: string; device_type: string }) =>
      updateTrustedDeviceApi(target, { nickname: nickname || null, device_type }),
    onSuccess: () => {
      setEditingKey(null)
      queryClient.invalidateQueries({ queryKey: ['devices'] })
      addToast({ type: 'success', title: 'Device updated', message: 'Saved nickname and category.' })
    },
  })

  const toggleRemoteMonitor = useMutation({
    mutationFn: ({ target, enabled }: { target: string; enabled: boolean }) =>
      toggleRemoteNodeMonitoringApi(target, enabled),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['remote-nodes'] })
    },
  })

  const disconnectRemote = useMutation({
    mutationFn: (target: string) => disconnectRemoteNodeApi(target),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['remote-nodes'] })
      addToast({ type: 'info', title: 'Remote node disconnected', message: 'Station removed cleanly.' })
    },
  })

  const filteredDevices = devices.filter(
    (d) =>
      d.ip.toLowerCase().includes(search.toLowerCase()) ||
      (d.vendor || '').toLowerCase().includes(search.toLowerCase()) ||
      (d.nickname || '').toLowerCase().includes(search.toLowerCase()) ||
      (d.device_type || '').toLowerCase().includes(search.toLowerCase())
  )

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="w-full sm:w-80">
          <Input
            placeholder="Filter by IP, vendor, type or nickname..."
            leftIcon={<Search className="w-4 h-4" />}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => refetch()}
            isLoading={isFetching}
            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
          >
            Reload
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => refreshScanMutation.mutate()}
            isLoading={refreshScanMutation.isPending}
            leftIcon={<Wifi className="w-3.5 h-3.5" />}
          >
            Rescan LAN
          </Button>
        </div>
      </div>

      {/* Discovered & Trusted LAN Devices */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          <Skeleton className="h-44" />
          <Skeleton className="h-44" />
          <Skeleton className="h-44" />
        </div>
      ) : filteredDevices.length === 0 ? (
        <Card className="p-8 text-center space-y-2">
          <p className="font-display text-base font-bold text-text-primary">No matching network devices</p>
          <p className="text-sm text-text-secondary">
            Click Rescan LAN or pair a Remote IoT telemetry station to populate this inventory.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredDevices.map((dev) => {
            const isEditing = editingKey === dev.mac
            return (
              <Card key={`${dev.mac}-${dev.ip}`} className="flex flex-col justify-between">
                <CardContent className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={
                          dev.is_pinned
                            ? 'w-11 h-11 rounded-2xl prism-metric-violet text-white flex items-center justify-center shrink-0'
                            : 'w-11 h-11 rounded-2xl bg-canvas-secondary text-violet-intelligence flex items-center justify-center shrink-0'
                        }
                      >
                        <DeviceTypeIcon type={dev.device_type} />
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-display text-sm sm:text-base font-bold text-text-primary truncate">
                          {dev.nickname || dev.hostname || dev.device_type || 'Network Device'}
                        </h3>
                        <p className="font-mono text-xs text-text-secondary truncate">{dev.ip}</p>
                      </div>
                    </div>

                    <div className="flex flex-wrap justify-end gap-1.5">
                      {dev.is_gateway && <Badge variant="info">Gateway</Badge>}
                      {dev.is_pinned ? (
                        <Badge variant="emerald">Trusted</Badge>
                      ) : (
                        <Badge variant="default">Discovered</Badge>
                      )}
                    </div>
                  </div>

                  {isEditing ? (
                    <div className="space-y-2.5 p-3 rounded-2xl bg-canvas-secondary border border-border-subtle">
                      <Input
                        label="Friendly Name"
                        value={editNickname}
                        onChange={(e) => setEditNickname(e.target.value)}
                        placeholder="e.g. Front Gate Camera"
                      />
                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-text-secondary">Category</label>
                        <select
                          value={editType}
                          onChange={(e) => setEditType(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-border-subtle bg-canvas-primary text-xs text-text-primary"
                        >
                          {DEVICE_TYPES.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="flex items-center gap-2 pt-1">
                        <Button
                          size="sm"
                          variant="primary"
                          isLoading={updateTrustedMutation.isPending}
                          onClick={() =>
                            updateTrustedMutation.mutate({
                              target: dev.mac || dev.ip,
                              nickname: editNickname,
                              device_type: editType,
                            })
                          }
                          leftIcon={<Check className="w-3.5 h-3.5" />}
                        >
                          Save
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setEditingKey(null)}
                          leftIcon={<X className="w-3.5 h-3.5" />}
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2 text-xs bg-canvas-secondary/70 p-3 rounded-2xl">
                      <div>
                        <p className="text-text-muted">Hardware Vendor</p>
                        <p className="font-semibold text-text-primary truncate">{dev.vendor || 'Unknown'}</p>
                      </div>
                      <div>
                        <p className="text-text-muted">MAC Address</p>
                        <p className="font-mono text-text-primary truncate">{dev.mac || '—'}</p>
                      </div>
                      <div>
                        <p className="text-text-muted">Classification</p>
                        <p className="font-semibold text-text-primary truncate">{dev.device_type}</p>
                      </div>
                      <div>
                        <p className="text-text-muted">Confidence</p>
                        <p className="font-semibold text-text-primary">
                          {typeof dev.confidence === 'number' ? `${Math.round(dev.confidence * 100)}%` : 'ARP'}
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-border-subtle">
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => navigate(`/app/monitoring?target=${encodeURIComponent(dev.ip)}`)}
                      leftIcon={<Radio className="w-3.5 h-3.5" />}
                    >
                      Monitor
                    </Button>

                    <div className="flex items-center gap-1.5">
                      {dev.is_pinned ? (
                        <>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setEditingKey(dev.mac)
                              setEditNickname(dev.nickname || dev.hostname || '')
                              setEditType(dev.device_type || 'IP Camera')
                            }}
                            aria-label="Edit device label"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => unpinMutation.mutate(dev.mac || dev.ip)}
                            leftIcon={<PinOff className="w-3.5 h-3.5" />}
                          >
                            Unpin
                          </Button>
                        </>
                      ) : (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => pinMutation.mutate(dev)}
                          leftIcon={<Pin className="w-3.5 h-3.5" />}
                        >
                          Pin Device
                        </Button>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {/* Remote Paired Stations Section */}
      {remoteNodes.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Remote Telemetry Stations ({remoteNodes.length})</CardTitle>
            <Badge variant="cyan">Remote IoT</Badge>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {remoteNodes.map((node: any) => {
              const targetId = node.node_id || node.ip || node.hostname
              return (
                <div
                  key={targetId}
                  className="p-4 rounded-2xl bg-canvas-secondary border border-border-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <p className="font-display text-sm font-bold text-text-primary">
                      {node.label || node.hostname || targetId}
                    </p>
                    <p className="text-xs font-mono text-text-secondary">
                      {node.ip || 'Remote Agent'} • {node.status || 'connected'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant={node.monitoring_enabled ? 'mint' : 'secondary'}
                      onClick={() =>
                        toggleRemoteMonitor.mutate({
                          target: targetId,
                          enabled: !node.monitoring_enabled,
                        })
                      }
                    >
                      {node.monitoring_enabled ? 'Streaming' : 'Enable Stream'}
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => disconnectRemote.mutate(targetId)}
                      leftIcon={<PowerOff className="w-3.5 h-3.5" />}
                    >
                      Disconnect
                    </Button>
                  </div>
                </div>
              )
            })}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
