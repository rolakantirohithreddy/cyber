import React, { useState } from 'react'
import {
  AreaChart,
  Area,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  ReferenceDot,
  CartesianGrid,
} from 'recharts'
import { Activity, Clock } from 'lucide-react'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card'
import { formatTimeOnly, formatNumber } from '@/utils/formatters'
import type { TrafficTimelineResponse } from '@/services/api/types'

interface ThreatTimelineWidgetProps {
  data?: TrafficTimelineResponse
  isLoading?: boolean
  selectedMinutes: number
  onSelectMinutes: (min: number) => void
}

export const ThreatTimelineWidget: React.FC<ThreatTimelineWidgetProps> = ({
  data,
  isLoading = false,
  selectedMinutes,
  onSelectMinutes,
}) => {
  const samples = data?.samples || []
  const incidents = data?.incidents || []

  // Pre-process chart items
  const chartData = samples.map((s) => ({
    time: formatTimeOnly(s.timestamp),
    rawTime: s.timestamp,
    packet_rate: s.packet_rate,
    risk_score: s.risk_score,
    source_ip: s.source_ip,
    prediction: s.prediction,
  }))

  const timeWindows = [15, 30, 60]

  return (
    <Card className="h-full flex flex-col">
      <CardHeader>
        <CardTitle>
          <Activity className="w-4 h-4 text-cyan-electric" />
          <span>Threat Activity Timeline</span>
        </CardTitle>

        {/* Time Window Buttons */}
        <div className="flex items-center gap-1.5 bg-canvas-secondary p-1 rounded-lg border border-border-subtle">
          <Clock className="w-3 h-3 text-text-muted ml-1" />
          {timeWindows.map((mins) => (
            <button
              key={mins}
              onClick={() => onSelectMinutes(mins)}
              className={`px-2 py-0.5 rounded text-[11px] font-mono transition-all ${
                selectedMinutes === mins
                  ? 'bg-cyan-electric/20 text-cyan-electric font-bold border border-cyan-electric/30'
                  : 'text-text-muted hover:text-text-primary'
              }`}
            >
              {mins}m
            </button>
          ))}
        </div>
      </CardHeader>

      <CardContent className="flex-1 min-h-[260px] p-2 pt-4">
        {isLoading ? (
          <div className="h-full flex items-center justify-center text-xs font-mono text-text-muted animate-pulse">
            Loading telemetry window...
          </div>
        ) : chartData.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-6 text-text-muted font-mono text-xs">
            <span>No traffic telemetry in the last {selectedMinutes} minutes.</span>
            <span className="text-[10px] text-text-muted/60 mt-1">Start wire capture or virtual lab to stream samples.</span>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id="packetGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#22D3EE" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#22D3EE" stopOpacity={0.0} />
                </linearGradient>
                <linearGradient id="riskGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#FF526D" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#FF526D" stopOpacity={0.0} />
                </linearGradient>
              </defs>

              <CartesianGrid strokeDasharray="3 3" stroke="#233444" opacity={0.4} vertical={false} />
              
              <XAxis
                dataKey="time"
                stroke="#64748B"
                fontSize={10}
                fontFamily="JetBrains Mono, monospace"
                tickLine={false}
              />
              
              <YAxis
                stroke="#64748B"
                fontSize={10}
                fontFamily="JetBrains Mono, monospace"
                tickLine={false}
              />

              <Tooltip
                content={({ active, payload }) => {
                  if (active && payload && payload.length) {
                    const item = payload[0].payload
                    return (
                      <div className="bg-canvas-elevated border border-border-strong p-2.5 rounded-lg shadow-xl text-xs font-mono space-y-1 z-30">
                        <div className="text-text-muted text-[10px]">{item.time} ({item.source_ip})</div>
                        <div className="text-cyan-electric">
                          Packet Rate: <strong>{formatNumber(item.packet_rate)} pps</strong>
                        </div>
                        <div className="text-crimson-threat">
                          Risk Score: <strong>{item.risk_score} / 100</strong>
                        </div>
                        <div className="text-text-secondary text-[10px]">
                          Classification: <strong>{item.prediction}</strong>
                        </div>
                      </div>
                    )
                  }
                  return null
                }}
              />

              {/* Packet Throughput Area */}
              <Area
                type="monotone"
                dataKey="packet_rate"
                stroke="#22D3EE"
                strokeWidth={1.5}
                fillOpacity={1}
                fill="url(#packetGrad)"
                name="Packet Rate (pps)"
              />

              {/* Risk Score Line */}
              <Line
                type="monotone"
                dataKey="risk_score"
                stroke="#FF526D"
                strokeWidth={1.5}
                dot={false}
                name="Risk Score"
              />

              {/* Correlated Incidents Dots */}
              {incidents.slice(0, 5).map((inc, i) => {
                const sampleMatch = chartData.find((s) => s.source_ip === inc.source_ip)
                if (!sampleMatch) return null
                return (
                  <ReferenceDot
                    key={`dot-${inc.id || i}`}
                    x={sampleMatch.time}
                    y={inc.risk_score || 80}
                    r={5}
                    fill="#FF526D"
                    stroke="#FFFFFF"
                    strokeWidth={1.5}
                  />
                )
              })}
            </AreaChart>
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  )
}
