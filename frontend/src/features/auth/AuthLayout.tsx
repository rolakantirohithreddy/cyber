import React from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Moon, Sun, ShieldCheck, Sparkles, BrainCircuit } from 'lucide-react'
import { KronosLogo } from '@/assets/brand/KronosLogo'
import { PrismIntelligenceOrb } from '@/assets/brand/PrismArtwork'
import { useThemeStore } from '@/stores/themeStore'

interface AuthLayoutProps {
  children: React.ReactNode
  title: string
  subtitle: string
}

export const AuthLayout: React.FC<AuthLayoutProps> = ({ children, title, subtitle }) => {
  const { resolvedTheme, toggleTheme } = useThemeStore()

  return (
    <div className="min-h-screen w-full flex flex-col bg-canvas">
      {/* Sticky Minimal Top Header */}
      <header className="h-16 px-4 sm:px-8 border-b border-border-subtle bg-canvas-primary/90 backdrop-blur-md flex items-center justify-between">
        <Link to="/" aria-label="KRONOS PRISM home" className="rounded-xl">
          <KronosLogo symbolSize={30} showSubtitle />
        </Link>

        <div className="flex items-center gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-text-secondary hover:text-text-primary transition-colors px-3 py-1.5 rounded-xl hover:bg-canvas-secondary"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to website</span>
          </Link>
          <button
            type="button"
            onClick={toggleTheme}
            className="p-2 rounded-xl border border-border-subtle bg-canvas-secondary hover:border-border-strong text-text-secondary hover:text-text-primary transition-colors"
            aria-label={`Switch to ${resolvedTheme === 'dark' ? 'PRISM Light' : 'PRISM Dark'} theme`}
          >
            {resolvedTheme === 'dark' ? (
              <Sun className="w-4 h-4 text-prism-peach" />
            ) : (
              <Moon className="w-4 h-4 text-violet-intelligence" />
            )}
          </button>
        </div>
      </header>

      {/* Split-Screen PRISM Authentication Layout */}
      <div className="flex-1 flex flex-col lg:flex-row">
        {/* Left: Colourful Dark-Charcoal PRISM Visual Artwork Panel */}
        <div className="hidden lg:flex lg:w-[46%] xl:w-1/2 relative flex-col justify-between p-12 bg-[#191923] text-[#F5F3FF] overflow-hidden border-r border-[#2C2C3E]">
          {/* Fluid Gradient Ribbons */}
          <div
            className="absolute -top-24 -left-24 w-96 h-96 rounded-full blur-3xl pointer-events-none opacity-45"
            style={{ background: 'radial-gradient(circle, #7038F5 0%, transparent 70%)' }}
          />
          <div
            className="absolute -bottom-24 right-0 w-96 h-96 rounded-full blur-3xl pointer-events-none opacity-35"
            style={{ background: 'radial-gradient(circle, #50B5A4 0%, transparent 70%)' }}
          />
          <div
            className="absolute top-1/2 left-1/3 w-72 h-72 rounded-full blur-3xl pointer-events-none opacity-25"
            style={{ background: 'radial-gradient(circle, #EF72C8 0%, transparent 70%)' }}
          />

          <div className="relative z-10 max-w-md space-y-3">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#232332] border border-[#2C2C3E] text-xs font-semibold text-[#C7B5FF]">
              <Sparkles className="w-3.5 h-3.5 text-[#EF72C8]" />
              KRONOS PRISM Workspace
            </span>
            <h2 className="font-display text-3xl font-bold leading-snug text-white">
              Intelligence beyond threats.
            </h2>
            <p className="text-sm text-[#B6B5CC] leading-relaxed">
              Sign in with your verified email credentials to monitor IoT devices, understand AI alerts in plain language, and approve safe responses.
            </p>
          </div>

          <div className="relative z-10 flex items-center justify-center my-auto py-6">
            <PrismIntelligenceOrb size={240} />
          </div>

          <div className="relative z-10 grid grid-cols-3 gap-4 pt-6 border-t border-[#2C2C3E] text-xs text-[#D6D4EC]">
            <div className="flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-[#50B5A4] shrink-0 mt-0.5" />
              <span>Gmail OTP Verified Access</span>
            </div>
            <div className="flex items-start gap-2">
              <BrainCircuit className="w-4 h-4 text-[#8657FF] shrink-0 mt-0.5" />
              <span>Two-Stage ML + TreeSHAP</span>
            </div>
            <div className="flex items-start gap-2">
              <Sparkles className="w-4 h-4 text-[#FFA477] shrink-0 mt-0.5" />
              <span>Role-Scoped Controls</span>
            </div>
          </div>
        </div>

        {/* Right: Clean, Focused PRISM Form Panel */}
        <div className="flex-1 flex flex-col justify-center items-center p-6 sm:p-12">
          <div className="w-full max-w-md space-y-6">
            <div className="space-y-1.5">
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-text-primary">
                {title}
              </h1>
              <p className="text-sm text-text-secondary leading-relaxed">{subtitle}</p>
            </div>

            <div className="bg-canvas-primary border border-border-subtle rounded-[22px] p-6 sm:p-8 shadow-prism-card">
              {children}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
