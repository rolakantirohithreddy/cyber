import React from 'react'

interface KronosSymbolProps extends React.SVGProps<SVGSVGElement> {
  size?: number
  className?: string
  glow?: boolean
}

export const KronosSymbol: React.FC<KronosSymbolProps> = ({
  size = 32,
  className = '',
  glow = true,
  ...props
}) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      {...props}
    >
      <defs>
        <radialGradient id="symbolGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#22D3EE" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#22D3EE" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="shieldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#22D3EE" />
          <stop offset="100%" stopColor="#A78BFA" />
        </linearGradient>
      </defs>

      {/* Ambient background glow */}
      {glow && <circle cx="24" cy="24" r="22" fill="url(#symbolGlow)" />}

      {/* Outer Chronos Coordinate Ring */}
      <circle
        cx="24"
        cy="24"
        r="21"
        stroke="#233444"
        strokeWidth="1.25"
        strokeDasharray="4 3"
      />
      <circle cx="24" cy="3" r="1.5" fill="#22D3EE" />
      <circle cx="45" cy="24" r="1.5" fill="#22D3EE" />
      <circle cx="24" cy="45" r="1.5" fill="#22D3EE" />
      <circle cx="3" cy="24" r="1.5" fill="#22D3EE" />

      {/* Middle Layered Angular Shield */}
      <polygon
        points="24,6 40,14 42,32 32,42 16,42 6,32 8,14"
        stroke="url(#shieldGrad)"
        strokeWidth="2"
        fill="#0C141E"
        fillOpacity="0.85"
      />

      {/* Inner Intelligence Core Diamond */}
      <polygon
        points="24,12 36,24 24,36 12,24"
        stroke="#A78BFA"
        strokeWidth="1.5"
        fill="#152230"
      />

      {/* Central Sentinel Vigilance Iris */}
      <circle cx="24" cy="24" r="5" fill="#22D3EE" />
      <circle cx="24" cy="24" r="2.25" fill="#080D14" />
      <circle cx="25.5" cy="22.5" r="0.75" fill="#FFFFFF" />
    </svg>
  )
}
