import React from 'react'
import { Link } from 'react-router-dom'
import { KronosLogo } from '@/assets/brand/KronosLogo'
import { AnimatedCore } from '@/assets/brand/AnimatedCore'
import { useThemeStore } from '@/stores/themeStore'
import { ArrowLeft, ShieldCheck, BrainCircuit, Layers, Sun, Moon } from 'lucide-react'

interface AuthLayoutProps {
  children: React.ReactNode
  title: string
  subtitle: string
}

export const AuthLayout: React.FC<AuthLayoutProps> = ({ children, title, subtitle }) => {
  const { resolvedTheme, toggleTheme } = useThemeStore()

  return (
    <div className="min-h-screen w-full flex flex-col bg-canvas">
      {/* Cloud-console style minimal auth header */}
      <header className="h-16 px-4 sm:px-8 border-b border-border-subtle bg-canvas-primary/85 backdrop-blur-md flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link to="/" aria-label="KRONOS home">
            <KronosLogo symbolSize={30} showSubtitle={true} />
          </Link>
        </div>

        <div className="flex items-center gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-text-secondary hover:text-text-primary transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to public website</span>
          </Link>
          <button
            type="button"
            onClick={toggleTheme}
            className="p-2 rounded-lg border border-border-subtle bg-canvas-secondary/80 hover:border-border-strong text-text-secondary hover:text-text-primary transition-colors"
            aria-label={`Switch to ${resolvedTheme === 'dark' ? 'Light' : 'Dark'} theme`}
          >
            {resolvedTheme === 'dark' ? (
              <Sun className="w-4 h-4 text-amber-warning" />
            ) : (
              <Moon className="w-4 h-4 text-violet-intelligence" />
            )}
          </button>
        </div>
      </header>

      {/* Main Split Console Authentication Container */}
      <div className="flex-1 flex flex-col lg:flex-row">
        {/* Left: Calm artistic security overview panel */}
        <div className="hidden lg:flex lg:w-5/12 xl:w-1/2 relative flex-col justify-between p-12 border-r border-border-subtle bg-canvas-secondary/50 overflow-hidden">
          <div className="absolute inset-0 aurora-gradient opacity-55 pointer-events-none" />

          <div className="relative z-10 max-w-md space-y-2">
            <span className="inline-block text-xs font-mono font-semibold uppercase tracking-wider text-violet-intelligence">
              KRONOS Identity Access
            </span>
            <h2 className="font-display text-2xl font-bold text-text-primary leading-snug">
              Verified operator access to explainable IoT defense.
            </h2>
            <p className="text-sm text-text-secondary leading-relaxed">
              Sign in with your verified account to monitor devices, investigate alerts, review SHAP evidence, and manage safety-checked mitigations.
            </p>
          </div>

          <div className="relative z-10 flex items-center justify-center my-auto py-4">
            <AnimatedCore className="w-80 h-80" />
          </div>

          <div className="relative z-10 grid grid-cols-3 gap-4 pt-6 border-t border-border-subtle text-xs text-text-secondary">
            <div className="flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-signal shrink-0 mt-0.5" />
              <span>Email OTP verified accounts</span>
            </div>
            <div className="flex items-start gap-2">
              <BrainCircuit className="w-4 h-4 text-violet-intelligence shrink-0 mt-0.5" />
              <span>Two-Stage ML + TreeSHAP</span>
            </div>
            <div className="flex items-start gap-2">
              <Layers className="w-4 h-4 text-cyan-electric shrink-0 mt-0.5" />
              <span>Role-scoped security actions</span>
            </div>
          </div>
        </div>

        {/* Right: Focused AWS-inspired authentication card */}
        <div className="flex-1 flex flex-col justify-center items-center p-6 sm:p-12">
          <div className="w-full max-w-md space-y-6">
            <div className="space-y-1.5">
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-text-primary">
                {title}
              </h1>
              <p className="text-sm text-text-secondary">{subtitle}</p>
            </div>

            <div className="bg-canvas-primary border border-border-subtle rounded-2xl p-6 sm:p-7 shadow-panel">
              {children}
            </div>

            <p className="text-center text-xs text-text-muted">
              Protected by hashed passwords, brute-force lockout, and single-use HMAC OTP verification.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
