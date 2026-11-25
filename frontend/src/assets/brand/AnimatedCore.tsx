import React from 'react'

export const AnimatedCore: React.FC<{ className?: string }> = ({ className = '' }) => {
  return (
    <div className={`relative flex items-center justify-center ${className}`}>
      <svg
        viewBox="0 0 500 500"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full max-w-[420px] max-h-[420px]"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="coreGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="var(--electric-cyan)" stopOpacity="0.28" />
            <stop offset="50%" stopColor="var(--intelligence-violet)" stopOpacity="0.16" />
            <stop offset="100%" stopColor="var(--canvas-bg)" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="orbitGrad1" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="var(--electric-cyan)" stopOpacity="0.85" />
            <stop offset="100%" stopColor="var(--electric-cyan)" stopOpacity="0.15" />
          </linearGradient>
          <linearGradient id="orbitGrad2" x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="var(--intelligence-violet)" stopOpacity="0.85" />
            <stop offset="100%" stopColor="var(--intelligence-violet)" stopOpacity="0.15" />
          </linearGradient>
        </defs>

        <circle cx="250" cy="250" r="230" fill="url(#coreGlow)" />
        <circle cx="250" cy="250" r="200" stroke="var(--border-strong)" strokeWidth="1" strokeDasharray="4 7" opacity="0.7" />
        <circle cx="250" cy="250" r="160" stroke="var(--border-subtle)" strokeWidth="1.5" strokeDasharray="8 8" opacity="0.9" />

        <g className="animate-spin-slow origin-center">
          <circle cx="250" cy="250" r="130" stroke="url(#orbitGrad1)" strokeWidth="1.75" strokeDasharray="44 176" />
          <circle cx="380" cy="250" r="4.5" fill="var(--electric-cyan)" />
          <circle cx="120" cy="250" r="4.5" fill="var(--electric-cyan)" />
        </g>

        <g className="animate-spin-slow origin-center" style={{ animationDirection: 'reverse', animationDuration: '24s' }}>
          <circle cx="250" cy="250" r="100" stroke="url(#orbitGrad2)" strokeWidth="1.75" strokeDasharray="64 136" />
          <circle cx="250" cy="150" r="4" fill="var(--intelligence-violet)" />
          <circle cx="250" cy="350" r="4" fill="var(--intelligence-violet)" />
        </g>

        <line x1="250" y1="50" x2="250" y2="450" stroke="var(--border-subtle)" strokeWidth="0.75" strokeDasharray="4 4" opacity="0.6" />
        <line x1="50" y1="250" x2="450" y2="250" stroke="var(--border-subtle)" strokeWidth="0.75" strokeDasharray="4 4" opacity="0.6" />

        <polygon
          points="250,180 310,215 310,285 250,320 190,285 190,215"
          stroke="var(--electric-cyan)"
          strokeWidth="2"
          fill="var(--surface-primary)"
        />
        <polygon
          points="250,200 295,225 295,275 250,300 205,275 205,225"
          stroke="var(--intelligence-violet)"
          strokeWidth="1.5"
          fill="var(--surface-secondary)"
          opacity="0.95"
        />

        <circle cx="250" cy="250" r="20" fill="var(--electric-cyan)" opacity="0.18" className="animate-ping-slow origin-center" />
        <circle cx="250" cy="250" r="12" fill="var(--intelligence-violet)" />
        <circle cx="250" cy="250" r="5" fill="#FFFFFF" />

        <text x="250" y="346" fill="var(--text-muted)" fontSize="10" fontFamily="JetBrains Mono, monospace" textAnchor="middle" letterSpacing="2">
          KRONOS ENGINE // ACTIVE
        </text>
        <text x="250" y="362" fill="var(--electric-cyan)" fontSize="9.5" fontFamily="JetBrains Mono, monospace" textAnchor="middle" letterSpacing="1">
          39 FEATURES // 6 AGENTS
        </text>
      </svg>
    </div>
  )
}
