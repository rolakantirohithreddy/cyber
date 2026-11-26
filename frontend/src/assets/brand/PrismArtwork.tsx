import React, { useId } from 'react'
import { cn } from '@/utils/cn'

/**
 * Animated organic PRISM Intelligence Orb used for the floating assistant
 * and AI highlights.
 */
export const PrismIntelligenceOrb: React.FC<{ size?: number; className?: string }> = ({
  size = 28,
  className,
}) => {
  const uid = useId().replace(/:/g, '')
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      className={cn('shrink-0', className)}
    >
      <defs>
        <linearGradient id={`orb-grad-${uid}`} x1="6" y1="6" x2="42" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.98" />
          <stop offset="45%" stopColor="#C4B5FD" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#67E8F9" stopOpacity="0.95" />
        </linearGradient>
      </defs>
      <circle cx="24" cy="24" r="20" fill="rgba(255,255,255,0.14)" />
      <path
        d="M24 7C27 17 31 21 41 24C31 27 27 31 24 41C21 31 17 27 7 24C17 21 21 17 24 7Z"
        fill={`url(#orb-grad-${uid})`}
      />
      <circle cx="24" cy="24" r="4" fill="#7038F5" />
    </svg>
  )
}

/**
 * Fluid Stripe-inspired PRISM banner wave & connected-mesh decorative artwork
 * for the Overview Intelligence Banner and Split-Screen Auth panels.
 */
export const PrismBannerArtwork: React.FC<{ className?: string }> = ({ className }) => {
  const uid = useId().replace(/:/g, '')
  return (
    <svg
      viewBox="0 0 420 220"
      fill="none"
      aria-hidden="true"
      className={cn('pointer-events-none select-none', className)}
    >
      <defs>
        <linearGradient id={`ribbon1-${uid}`} x1="0" y1="0" x2="420" y2="220" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#43AFE4" stopOpacity="0.55" />
          <stop offset="50%" stopColor="#50B5A4" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#94CD54" stopOpacity="0.55" />
        </linearGradient>
        <linearGradient id={`ribbon2-${uid}`} x1="40" y1="180" x2="380" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#EF72C8" stopOpacity="0.5" />
          <stop offset="100%" stopColor="#FFA477" stopOpacity="0.55" />
        </linearGradient>
      </defs>

      <path
        d="M-10 175C75 110 135 205 225 140C300 86 345 145 430 65V230H-10V175Z"
        fill={`url(#ribbon1-${uid})`}
      />
      <path
        d="M40 195C130 120 195 160 280 95C335 53 385 75 430 35"
        stroke={`url(#ribbon2-${uid})`}
        strokeWidth="6"
        strokeLinecap="round"
        className="prism-flow-dash"
      />

      {/* Connected node constellation */}
      <g className="prism-float-slow">
        <circle cx="115" cy="96" r="24" fill="rgba(255,255,255,0.12)" stroke="rgba(255,255,255,0.35)" />
        <circle cx="115" cy="96" r="7" fill="#50B5A4" />
      </g>
      <g className="prism-float-delayed">
        <circle cx="248" cy="72" r="32" fill="rgba(255,255,255,0.16)" stroke="rgba(255,255,255,0.45)" />
        <path d="M248 54L263 63V79L248 88L233 79V63L248 54Z" fill="#FFFFFF" fillOpacity="0.88" />
        <circle cx="248" cy="71" r="4" fill="#7038F5" />
      </g>
      <g className="prism-float-slow">
        <circle cx="348" cy="126" r="20" fill="rgba(255,255,255,0.14)" stroke="rgba(255,255,255,0.38)" />
        <circle cx="348" cy="126" r="6" fill="#FFA477" />
      </g>

      <line x1="138" y1="90" x2="217" y2="75" stroke="rgba(255,255,255,0.45)" strokeWidth="1.5" strokeDasharray="4 4" />
      <line x1="278" y1="84" x2="331" y2="118" stroke="rgba(255,255,255,0.45)" strokeWidth="1.5" strokeDasharray="4 4" />
    </svg>
  )
}
