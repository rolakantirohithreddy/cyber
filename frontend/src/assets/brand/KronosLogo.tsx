import React from 'react'
import { KronosSymbol } from './KronosSymbol'
import { cn } from '@/utils/cn'

interface KronosLogoProps {
  symbolSize?: number
  showSubtitle?: boolean
  inverted?: boolean
  className?: string
}

export const KronosLogo: React.FC<KronosLogoProps> = ({
  symbolSize = 34,
  showSubtitle = false,
  inverted = false,
  className,
}) => {
  return (
    <div className={cn('inline-flex items-center gap-3 select-none', className)}>
      <KronosSymbol size={symbolSize} />
      <div className="leading-tight">
        <div className="flex items-center gap-1.5">
          <span
            className={cn(
              'font-display font-extrabold tracking-tight text-base sm:text-lg',
              inverted ? 'text-white' : 'text-text-primary'
            )}
          >
            KRONOS
          </span>
          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-gradient-to-r from-[#7038F5] to-[#EF72C8] text-white">
            PRISM
          </span>
        </div>
        {showSubtitle && (
          <p className={cn('text-[11px] font-medium', inverted ? 'text-white/65' : 'text-text-muted')}>
            Intelligence beyond threats.
          </p>
        )}
      </div>
    </div>
  )
}
