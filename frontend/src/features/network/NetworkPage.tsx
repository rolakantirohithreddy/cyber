import React, { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Cpu, Network, Plus, Copy, CheckCircle2, RefreshCw } from 'lucide-react'
import { DeviceInventoryPage } from '@/features/devices/DeviceInventoryPage'
import { NetworkTopologyPage } from './NetworkTopologyPage'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { Input } from '@/components/ui/Input'
import { Badge } from '@/components/ui/Badge'
import { createPairingCodeApi, getPairingStatusApi, type PairingCodeResponse } from '@/services/api/devices'
import { useNotificationStore } from '@/stores/notificationStore'
import { cn } from '@/utils/cn'

interface NetworkPageProps {
  defaultTab?: 'devices' | 'topology'
}

export const NetworkPage: React.FC<NetworkPageProps> = ({ defaultTab = 'devices' }) => {
  const [tab, setTab] = useState<'devices' | 'topology'>(defaultTab)
  const [connectModalOpen, setConnectModalOpen] = useState(false)
  const [stationLabel, setStationLabel] = useState('Remote IoT Camera Station')
  const [expectedIp, setExpectedIp] = useState('')
  const [pairingData, setPairingData] = useState<PairingCodeResponse | null>(null)
  const [pairingStatusText, setPairingStatusText] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const addToast = useNotificationStore((s) => s.addToast)

  const createCodeMutation = useMutation({
    mutationFn: () => createPairingCodeApi(stationLabel.trim() || 'Remote IoT Station', expectedIp.trim() || null),
    onSuccess: (res) => {
      setPairingData(res)
      setPairingStatusText('Waiting for remote agent handshake...')
    },
    onError: (err: any) => {
      addToast({
        type: 'danger',
        title: 'Pairing code error',
        message: err?.response?.data?.detail || 'Could not generate pairing code.',
      })
    },
  })

  const checkPairingStatus = async () => {
    if (!pairingData?.pairing_code) return
    try {
      const st = await getPairingStatusApi(pairingData.pairing_code)
      setPairingStatusText(
        st.status === 'paired'
          ? `Paired with ${st.node_info?.hostname || st.label}!`
          : `Status: ${st.status} (${st.expires_in_seconds}s remaining)`
      )
    } catch {
      setPairingStatusText('Unable to poll pairing status.')
    }
  }

  const copyCommand = () => {
    if (!pairingData?.pairing_code) return
    const cmd = `python remote_iot_lab/remote_iot_station.py --pairing-code ${pairingData.pairing_code} --server http://${window.location.hostname}:8000`
    navigator.clipboard.writeText(cmd).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    })
  }

  return (
    <div className="space-y-6">
      {/* Header Row with Tab Switcher & Connect Device Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="Network view tabs"
          className="inline-flex p-1.5 rounded-2xl bg-canvas-primary border border-border-subtle shadow-sm w-fit"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'devices'}
            onClick={() => setTab('devices')}
            className={cn(
              'flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all',
              tab === 'devices'
                ? 'kronos-btn-primary text-white shadow-sm'
                : 'text-text-secondary hover:text-text-primary'
            )}
          >
            <Cpu className="w-4 h-4" />
            Devices
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'topology'}
            onClick={() => setTab('topology')}
            className={cn(
              'flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all',
              tab === 'topology'
                ? 'kronos-btn-primary text-white shadow-sm'
                : 'text-text-secondary hover:text-text-primary'
            )}
          >
            <Network className="w-4 h-4" />
            Network Map
          </button>
        </div>

        <Button
          variant="primary"
          size="md"
          onClick={() => setConnectModalOpen(true)}
          leftIcon={<Plus className="w-4 h-4" />}
        >
          Connect Device
        </Button>
      </div>

      {tab === 'devices' ? <DeviceInventoryPage /> : <NetworkTopologyPage />}

      {/* Remote IoT Station Pairing Modal */}
      <Modal
        isOpen={connectModalOpen}
        onClose={() => setConnectModalOpen(false)}
        title="Connect Remote IoT Device"
        description="Generate a temporary one-time pairing code to link an external device station."
        size="md"
      >
        <div className="space-y-4">
          <Input
            label="Station Label"
            value={stationLabel}
            onChange={(e) => setStationLabel(e.target.value)}
            placeholder="e.g. Raspberry Pi Garage Monitor"
          />
          <Input
            label="Expected Remote IP (Optional)"
            value={expectedIp}
            onChange={(e) => setExpectedIp(e.target.value)}
            placeholder="e.g. 192.168.1.42"
          />

          <Button
            variant="primary"
            className="w-full"
            isLoading={createCodeMutation.isPending}
            onClick={() => createCodeMutation.mutate()}
          >
            Generate Pairing Code
          </Button>

          {pairingData && (
            <div className="p-4 rounded-2xl bg-canvas-secondary border border-border-subtle space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-text-secondary">Pairing Code</span>
                <Badge variant="violet">{pairingData.status}</Badge>
              </div>
              <p className="font-mono text-2xl font-extrabold tracking-widest text-violet-intelligence text-center py-2 rounded-xl bg-canvas-primary border border-border-subtle">
                {pairingData.pairing_code}
              </p>
              <p className="text-xs text-text-secondary leading-relaxed">
                {pairingData.instructions}
              </p>

              <div className="flex items-center justify-between gap-2 pt-1">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={copyCommand}
                  leftIcon={copied ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-signal" /> : <Copy className="w-3.5 h-3.5" />}
                >
                  {copied ? 'Copied Command' : 'Copy Agent Command'}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={checkPairingStatus}
                  leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                >
                  Check Status
                </Button>
              </div>

              {pairingStatusText && (
                <p className="text-xs font-medium text-text-primary pt-1">{pairingStatusText}</p>
              )}
            </div>
          )}
        </div>
      </Modal>
    </div>
  )
}
export default NetworkPage
