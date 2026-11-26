import React from 'react'
import { Camera, Wifi, ShieldCheck, BrainCircuit, Activity } from 'lucide-react'

/**
 * Custom editorial PRISM Hero Artwork illustrating connected IoT devices,
 * flowing telemetry beams refracting through an explainable AI prism.
 * (Purely illustrative animated visual — clearly distinct from live metrics.)
 */
export const HeroArtwork: React.FC = () => {
  return (
    <div className="relative w-full max-w-[540px] mx-auto select-none" aria-hidden="true">
      {/* Fluid Gradient Aura */}
      <div
        className="absolute -inset-6 rounded-[40px] opacity-65 blur-2xl pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at 22% 24%, rgba(112, 56, 245, 0.28), transparent 55%), radial-gradient(circle at 80% 25%, rgba(67, 175, 228, 0.24), transparent 52%), radial-gradient(circle at 60% 85%, rgba(80, 181, 164, 0.24), transparent 55%)',
        }}
      />

      <div className="relative rounded-[28px] bg-canvas-primary border border-border-subtle shadow-prism-float p-6 sm:p-7 overflow-hidden">
        {/* Top Illustrative Strip */}
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-border-subtle">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-prism-violet" />
            <span className="w-2.5 h-2.5 rounded-full bg-prism-mint" />
            <span className="w-2.5 h-2.5 rounded-full bg-prism-peach" />
            <span className="ml-1 text-xs font-semibold text-text-secondary">
              PRISM Intelligence Engine
            </span>
          </div>
          <span className="px-2.5 py-0.5 rounded-full bg-prism-violet/12 text-violet-intelligence text-[11px] font-bold">
            Illustrative Preview
          </span>
        </div>

        {/* SVG Optical Refraction + Connected Nodes Canvas */}
        <div className="relative my-5">
          <svg
            viewBox="0 0 460 230"
            className="w-full h-auto"
            role="presentation"
          >
            <defs>
              <linearGradient id="prismBeamIn" x1="0%" y1="50%" x2="100%" y2="50%">
                <stop offset="0%" stopColor="#43AFE4" stopOpacity="0.2" />
                <stop offset="100%" stopColor="#8657FF" stopOpacity="0.95" />
              </linearGradient>
              <linearGradient id="prismCore" x1="10%" y1="0%" x2="90%" y2="100%">
                <stop offset="0%" stopColor="#7038F5" />
                <stop offset="55%" stopColor="#8657FF" />
                <stop offset="100%" stopColor="#EF72C8" />
              </linearGradient>
              <linearGradient id="rayMint" x1="0%" y1="50%" x2="100%" y2="20%">
                <stop offset="0%" stopColor="#EF72C8" />
                <stop offset="100%" stopColor="#50B5A4" />
              </linearGradient>
              <linearGradient id="rayBlue" x1="0%" y1="50%" x2="100%" y2="50%">
                <stop offset="0%" stopColor="#8657FF" />
                <stop offset="100%" stopColor="#43AFE4" />
              </linearGradient>
              <linearGradient id="rayPeach" x1="0%" y1="50%" x2="100%" y2="85%">
                <stop offset="0%" stopColor="#EF72C8" />
                <stop offset="100%" stopColor="#FFA477" />
              </linearGradient>
            </defs>

            {/* Incoming Network Packet Ribbons */}
            <path d="M 38 66 Q 120 66 196 112" fill="none" stroke="url(#prismBeamIn)" strokeWidth="3.5" strokeLinecap="round" strokeDasharray="6 6" />
            <path d="M 38 115 L 196 115" fill="none" stroke="url(#prismBeamIn)" strokeWidth="4.5" strokeLinecap="round" />
            <path d="M 38 164 Q 120 164 196 118" fill="none" stroke="url(#prismBeamIn)" strokeWidth="3.5" strokeLinecap="round" strokeDasharray="6 6" />

            {/* Dispersed AI Intelligence Spectrum Rays */}
            <path d="M 262 108 Q 332 62 418 54" fill="none" stroke="url(#rayMint)" strokeWidth="4" strokeLinecap="round" />
            <path d="M 265 115 L 418 115" fill="none" stroke="url(#rayBlue)" strokeWidth="4" strokeLinecap="round" />
            <path d="M 262 122 Q 332 168 418 176" fill="none" stroke="url(#rayPeach)" strokeWidth="4" strokeLinecap="round" />

            {/* Central PRISM Hexagon */}
            <polygon
              points="230,54 276,94 260,158 200,158 184,94"
              fill="url(#prismCore)"
              fillOpacity="0.16"
              stroke="url(#prismCore)"
              strokeWidth="2.5"
            />
            <polygon
              points="230,72 258,100 248,142 212,142 202,100"
              fill="url(#prismCore)"
            />

            {/* Endpoint Nodes */}
            <circle cx="38" cy="66" r="14" fill="#202031" />
            <circle cx="38" cy="115" r="14" fill="#202031" />
            <circle cx="38" cy="164" r="14" fill="#202031" />
            <circle cx="420" cy="54" r="16" fill="#50B5A4" fillOpacity="0.2" stroke="#50B5A4" strokeWidth="2" />
            <circle cx="420" cy="115" r="16" fill="#43AFE4" fillOpacity="0.2" stroke="#43AFE4" strokeWidth="2" />
            <circle cx="420" cy="176" r="16" fill="#FFA477" fillOpacity="0.25" stroke="#FFA477" strokeWidth="2" />
          </svg>

          {/* Floating Accessible Node Chips Over SVG Endpoints */}
          <div className="grid grid-cols-3 gap-2.5 mt-2">
            <div className="rounded-2xl bg-canvas-secondary border border-border-subtle p-3 flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-prism-violet/14 text-violet-intelligence flex items-center justify-center shrink-0">
                <Camera className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-text-primary truncate">Smart Devices</p>
                <p className="text-[10px] text-text-secondary truncate">39 flow signals</p>
              </div>
            </div>

            <div className="rounded-2xl bg-canvas-secondary border border-border-subtle p-3 flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-prism-blue/16 text-blue-info flex items-center justify-center shrink-0">
                <BrainCircuit className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-text-primary truncate">2-Stage AI</p>
                <p className="text-[10px] text-text-secondary truncate">+ TreeSHAP</p>
              </div>
            </div>

            <div className="rounded-2xl bg-canvas-secondary border border-border-subtle p-3 flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-prism-mint/18 text-emerald-signal flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-text-primary truncate">Safe Action</p>
                <p className="text-[10px] text-text-secondary truncate">Human review</p>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Colourful Metric Pill Strip */}
        <div className="grid grid-cols-3 gap-2.5 pt-2">
          <div className="rounded-2xl prism-metric-violet p-3 text-white">
            <div className="flex items-center gap-1.5 text-[11px] font-medium opacity-90">
              <Wifi className="w-3.5 h-3.5" />
              Attack Classes
            </div>
            <p className="font-display text-lg font-extrabold mt-0.5">33</p>
          </div>
          <div className="rounded-2xl prism-metric-mint p-3 text-white">
            <div className="flex items-center gap-1.5 text-[11px] font-medium opacity-90">
              <BrainCircuit className="w-3.5 h-3.5" />
              AI Agents
            </div>
            <p className="font-display text-lg font-extrabold mt-0.5">6</p>
          </div>
          <div className="rounded-2xl prism-metric-peach p-3 text-[#202031]">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold opacity-90">
              <Activity className="w-3.5 h-3.5" />
              Flow Features
            </div>
            <p className="font-display text-lg font-extrabold mt-0.5">39</p>
          </div>
        </div>
      </div>
    </div>
  )
}
