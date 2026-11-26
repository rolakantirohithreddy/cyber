import React, { useId } from 'react'
import { cn } from '@/utils/cn'

interface KronosSymbolProps {
  size?: number
  className?: string
  animated?: boolean
}

export const KronosSymbol: React.FC<KronosSymbolProps> = ({
  size = 34,
  className,
  animated = false,
}) => {
  const uid = useId().replace(/:/g, '')
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={cn(animated && 'prism-pulse-soft', className)}
    >
      <defs>
        <linearGradient id={`prism-top-${uid}`} x1="12" y1="10" x2="52" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#8657FF" />
          <stop offset="55%" stopColor="#43AFE4" />
          <stop offset="100%" stopColor="#50B5A4" />
        </linearGradient>
        <linearGradient id={`prism-right-${uid}`} x1="32" y1="24" x2="52" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#EF72C8" />
          <stop offset="100%" stopColor="#FFA477" />
        </linearGradient>
        <linearGradient id={`prism-left-${uid}`} x1="12" y1="22" x2="32" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#7038F5" />
          <stop offset="100%" stopColor="#43AFE4" />
        </linearGradient>
      </defs>

      <rect x="4" y="4" width="56" height="56" rx="16" fill="#191923" stroke="rgba(134,87,255,0.4)" strokeWidth="1.5" />
      <path d="M32 12L50 22.5L32 32.5L14 22.5L32 12Z" fill={`url(#prism-top-${uid})`} />
      <path d="M14 22.5L32 32.5V52L14 41.5V22.5Z" fill={`url(#prism-left-${uid})`} fillOpacity="0.92" />
      <path d="M32 32.5L50 22.5V41.5L32 52V32.5Z" fill={`url(#prism-right-${uid})`} fillOpacity="0.92" />
      <circle cx="32" cy="32.5" r="4.2" fill="#FFFFFF" />
      <circle cx="32" cy="32.5" r="7.5" stroke="#FFFFFF" strokeOpacity="0.35" strokeWidth="1.2" />
    </svg>
  )
}
