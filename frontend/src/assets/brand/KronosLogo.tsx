import React from 'react'
import { KronosSymbol } from './KronosSymbol'

interface KronosLogoProps {
  className?: string
  symbolSize?: number
  showSubtitle?: boolean
  showTagline?: boolean
  compact?: boolean
}

export const KronosLogo: React.FC<KronosLogoProps> = ({
  className = '',
  symbolSize = 34,
  showSubtitle = true,
  showTagline = false,
  compact = false,
}) => {
  return (
    <div className={`flex items-center gap-3 select-none ${className}`}>
      <KronosSymbol size={symbolSize} />
      
      {!compact && (
        <div className="flex flex-col">
          <div className="flex items-baseline gap-2">
            <span className="font-display text-lg font-bold tracking-widest text-text-primary uppercase">
              KRONOS
            </span>
            <span className="text-[10px] font-mono uppercase tracking-wider text-cyan-electric bg-cyan-electric/10 px-1.5 py-0.5 rounded border border-cyan-electric/25">
              v1.0
            </span>
          </div>

          {showSubtitle && (
            <span className="text-[10px] font-mono tracking-wide text-text-muted uppercase">
              Cyber Intelligence Command
            </span>
          )}

          {showTagline && (
            <span className="text-[11px] text-text-secondary mt-0.5 tracking-tight">
              Detect. Understand. Respond.
            </span>
          )}
        </div>
      )}
    </div>
  )
}
