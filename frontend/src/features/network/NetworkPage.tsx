import React, { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Cpu, Network } from 'lucide-react'
import { DeviceInventoryPage } from '@/features/devices/DeviceInventoryPage'
import { NetworkTopologyPage } from '@/features/topology/NetworkTopologyPage'
import { PageIntroBanner } from '@/components/ui/GlossaryTerm'
import { cn } from '@/utils/cn'

type NetworkTab = 'devices' | 'topology'

export const NetworkPage: React.FC<{ initialTab?: NetworkTab }> = ({ initialTab = 'devices' }) => {
  const [searchParams, setSearchParams] = useSearchParams()
  const urlTab = searchParams.get('tab') as NetworkTab | null
  const [activeTab, setActiveTab] = useState<NetworkTab>(
    urlTab && ['devices', 'topology'].includes(urlTab) ? urlTab : initialTab
  )

  useEffect(() => {
    if (urlTab && ['devices', 'topology'].includes(urlTab)) {
      setActiveTab(urlTab)
    } else {
      setActiveTab(initialTab)
    }
  }, [urlTab, initialTab])

  const switchTab = (tab: NetworkTab) => {
    setActiveTab(tab)
    setSearchParams(tab === 'devices' ? {} : { tab })
  }

  return (
    <div className="space-y-5 max-w-[1720px] mx-auto">
      <PageIntroBanner
        title="Network & Connected Devices"
        dataKind="live"
        safetyNote="Discovery scans local devices; Remote pairing uses explicit time-limited codes"
        description="View discovered devices on your Wi-Fi/LAN, visualize how devices connect on the network map, pin trusted hardware, or pair a second remote IoT demo station."
        nextAction="Select any device to view its status or open Connect Remote IoT to pair an external machine."
      />

      <div className="flex flex-wrap gap-2 border-b border-border-subtle pb-3" role="tablist" aria-label="Network views">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'devices'}
          onClick={() => switchTab('devices')}
          className={cn(
            'inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-medium border transition-colors',
            activeTab === 'devices'
              ? 'bg-violet-intelligence/12 border-violet-intelligence text-violet-intelligence font-semibold'
              : 'bg-canvas-primary border-border-subtle text-text-secondary hover:text-text-primary'
          )}
        >
          <Cpu className="w-4 h-4" />
          <span>Device Inventory &amp; Remote Pairing</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'topology'}
          onClick={() => switchTab('topology')}
          className={cn(
            'inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-medium border transition-colors',
            activeTab === 'topology'
              ? 'bg-violet-intelligence/12 border-violet-intelligence text-violet-intelligence font-semibold'
              : 'bg-canvas-primary border-border-subtle text-text-secondary hover:text-text-primary'
          )}
        >
          <Network className="w-4 h-4" />
          <span>Network Map (Topology)</span>
        </button>
      </div>

      {activeTab === 'devices' && <DeviceInventoryPage />}
      {activeTab === 'topology' && <NetworkTopologyPage />}
    </div>
  )
}

export default NetworkPage
