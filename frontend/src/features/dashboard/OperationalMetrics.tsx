import React from 'react'
import { Wifi, Activity, ShieldAlert, HeartPulse } from 'lucide-react'
import { formatNumber } from '@/utils/formatters'

interface OperationalMetricsProps {
  connectedDevices: number
  trustedDevices: number
  networkActivitySamples: number
  packetsObserved: number
  detectedThreats: number
  mitigatedThreats: number
  systemReady: boolean
  pipelineAlive: boolean
}

export const OperationalMetrics: React.FC<OperationalMetricsProps> = ({
  connectedDevices,
  trustedDevices,
  networkActivitySamples,
  packetsObserved,
  detectedThreats,
  mitigatedThreats,
  systemReady,
  pipelineAlive,
}) => {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-5">
      {/* 1. Violet Gradient Card — Connected Devices */}
      <div className="rounded-[22px] prism-metric-violet text-white p-5 sm:p-6 shadow-prism-violet flex flex-col justify-between min-h-[146px]">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-white/85 uppercase tracking-wider">
              Connected Devices
            </p>
            <p className="font-display text-3xl font-extrabold mt-2 leading-none">
              {formatNumber(connectedDevices)}
            </p>
          </div>
          <div className="w-10 h-10 rounded-2xl bg-white/18 flex items-center justify-center shrink-0">
            <Wifi className="w-5 h-5" />
          </div>
        </div>
        <p className="text-xs text-white/85 pt-4">
          {formatNumber(trustedDevices)} pinned trusted devices monitored across LAN &amp; remote links
        </p>
      </div>

      {/* 2. Mint Gradient Card — Network Activity */}
      <div className="rounded-[22px] prism-metric-mint text-white p-5 sm:p-6 shadow-prism-card flex flex-col justify-between min-h-[146px]">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-white/90 uppercase tracking-wider">
              Network Activity
            </p>
            <p className="font-display text-3xl font-extrabold mt-2 leading-none">
              {formatNumber(networkActivitySamples)}
            </p>
          </div>
          <div className="w-10 h-10 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
            <Activity className="w-5 h-5" />
          </div>
        </div>
        <p className="text-xs text-white/90 pt-4">
          {packetsObserved > 0
            ? `${formatNumber(packetsObserved)} packets captured in live session`
            : 'Analyzed telemetry flow windows logged'}
        </p>
      </div>

      {/* 3. Peach Gradient Card — Detected Threats */}
      <div className="rounded-[22px] prism-metric-peach text-[#202031] p-5 sm:p-6 shadow-prism-card flex flex-col justify-between min-h-[146px]">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-[#202031]/75 uppercase tracking-wider">
              Detected Threats
            </p>
            <p className="font-display text-3xl font-extrabold mt-2 leading-none">
              {formatNumber(detectedThreats)}
            </p>
          </div>
          <div className="w-10 h-10 rounded-2xl bg-[#202031]/10 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-5 h-5 text-[#202031]" />
          </div>
        </div>
        <p className="text-xs font-medium text-[#202031]/80 pt-4">
          {formatNumber(mitigatedThreats)} mitigated • Plain-English SHAP reviews ready
        </p>
      </div>

      {/* 4. Lime Gradient Card — System Health */}
      <div className="rounded-[22px] prism-metric-lime text-[#202031] p-5 sm:p-6 shadow-prism-card flex flex-col justify-between min-h-[146px]">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-[#202031]/75 uppercase tracking-wider">
              System Health
            </p>
            <p className="font-display text-2xl sm:text-3xl font-extrabold mt-2 leading-none">
              {systemReady ? 'Optimal' : 'Degraded'}
            </p>
          </div>
          <div className="w-10 h-10 rounded-2xl bg-[#202031]/10 flex items-center justify-center shrink-0">
            <HeartPulse className="w-5 h-5 text-[#202031]" />
          </div>
        </div>
        <p className="text-xs font-medium text-[#202031]/80 pt-4">
          {pipelineAlive ? 'AI detection pipeline worker active & responsive' : 'Check AI & capture worker readiness'}
        </p>
      </div>
    </div>
  )
}
