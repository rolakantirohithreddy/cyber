import React, { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, AlertCircle, CheckCircle2, MailWarning, ArrowRight } from 'lucide-react'
import { AuthLayout } from './AuthLayout'
import { Input } from '@/components/ui/Input'
import { Button } from '@/components/ui/Button'
import { useAuthStore } from '@/stores/authStore'

export const LoginPage: React.FC = () => {
  const navigate = useNavigate()
  const location = useLocation()
  const routeState = (location.state as { verifiedMessage?: string; prefillEmail?: string } | null) || null
  const loginStore = useAuthStore((s) => s.login)

  const [email, setEmail] = useState(routeState?.prefillEmail || '')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [touched, setTouched] = useState<{ email?: boolean; password?: boolean }>({})
  const [loading, setLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setTouched({ email: true, password: true })
    setErrorMessage(null)
    setUnverifiedEmail(null)

    if (!email.trim() || !password) {
      setErrorMessage('Please enter both your email address and password.')
      return
    }

    setLoading(true)
    try {
      await loginStore(email.trim(), password)
      navigate('/app', { replace: true })
    } catch (err: any) {
      const status = err?.response?.status
      const detail = err?.response?.data?.detail
      const msg = typeof detail === 'string' ? detail : err?.message || 'Unable to sign in right now.'

      if (status === 403 && msg.toLowerCase().includes('verify')) {
        setUnverifiedEmail(email.trim())
        setErrorMessage('This account still requires email verification before signing in.')
      } else {
        setErrorMessage(msg)
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to access KRONOS PRISM security monitoring and device insights."
    >
      <form onSubmit={handleSubmit} method="post" action="#" className="space-y-5">
        {routeState?.verifiedMessage && (
          <div
            role="status"
            className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-prism-mint/14 border border-prism-mint/35 text-xs sm:text-sm text-emerald-signal"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{routeState.verifiedMessage}</span>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="p-3.5 rounded-2xl bg-crimson-threat/10 border border-crimson-threat/30 text-xs sm:text-sm text-crimson-threat space-y-2"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
            {unverifiedEmail && (
              <div className="pt-1 flex items-center justify-between gap-2 border-t border-crimson-threat/20">
                <span className="inline-flex items-center gap-1.5 text-xs text-text-secondary">
                  <MailWarning className="w-3.5 h-3.5 text-amber-warning" />
                  Need to verify {unverifiedEmail}?
                </span>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    navigate('/verify-otp', {
                      state: { email: unverifiedEmail, notice: 'Enter your 6-digit OTP code or resend a fresh code.' },
                    })
                  }
                >
                  Verify Account
                </Button>
              </div>
            )}
          </div>
        )}

        <Input
          id="login-email"
          name="email"
          type="email"
          label="Email Address"
          placeholder="you@organization.com"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          onBlur={() => setTouched((t) => ({ ...t, email: true }))}
          error={touched.email && !email.trim() ? 'Email address is required.' : undefined}
          required
        />

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="login-password" className="text-xs font-semibold text-text-secondary">
              Password
            </label>
            <Link
              to="/forgot-password"
              className="text-xs font-semibold text-violet-intelligence hover:underline"
            >
              Forgot Password?
            </Link>
          </div>
          <Input
            id="login-password"
            name="current-password"
            type={showPassword ? 'text' : 'password'}
            placeholder="Enter your password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onBlur={() => setTouched((t) => ({ ...t, password: true }))}
            error={touched.password && !password ? 'Password is required.' : undefined}
            required
            rightIcon={
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
                className="p-1 text-text-muted hover:text-text-primary transition-colors"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            }
          />
        </div>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          isLoading={loading}
          className="w-full"
          rightIcon={<ArrowRight className="w-4 h-4" />}
        >
          Sign In
        </Button>

        <p className="text-center text-xs sm:text-sm text-text-secondary pt-1">
          New to KRONOS PRISM?{' '}
          <Link to="/register" className="font-semibold text-violet-intelligence hover:underline">
            Create an account
          </Link>
        </p>
      </form>
    </AuthLayout>
  )
}
