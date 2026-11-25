import React, { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Mail, Lock, Eye, EyeOff, AlertCircle, CheckCircle2 } from 'lucide-react'
import { AuthLayout } from './AuthLayout'
import { Input } from '@/components/ui/Input'
import { Button } from '@/components/ui/Button'
import { useAuthStore } from '@/stores/authStore'

export const LoginPage: React.FC = () => {
  const navigate = useNavigate()
  const location = useLocation()
  const { login, token, user } = useAuthStore()

  const rawFrom = (location.state as { from?: { pathname?: string; search?: string } } | null)?.from
  const candidatePath = rawFrom?.pathname ? `${rawFrom.pathname}${rawFrom.search || ''}` : '/app'
  const postLoginTarget = candidatePath.startsWith('/app') ? candidatePath : '/app'
  const notice = (location.state as { notice?: string } | null)?.notice || null

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    if (token && user) {
      navigate(postLoginTarget, { replace: true })
    }
  }, [token, user, postLoginTarget, navigate])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)
    setLoading(true)

    try {
      await login(email, password)
      navigate(postLoginTarget, { replace: true })
    } catch (err: any) {
      const msg = err.message || 'Sign in failed'
      setErrorMessage(msg)
      if (msg.toLowerCase().includes('verify')) {
        navigate('/verify-otp', {
          state: {
            email,
            notice: 'Your email address is not verified yet. Enter your verification code or request a new one below.',
          },
        })
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout
      title="Sign in to KRONOS"
      subtitle="Enter your email and password to open the security console"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {notice && !errorMessage && (
          <div className="p-3.5 rounded-xl bg-emerald-signal/10 border border-emerald-signal/30 flex items-start gap-2.5 text-xs sm:text-sm text-emerald-signal">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{notice}</span>
          </div>
        )}

        {errorMessage && (
          <div className="p-3.5 rounded-xl bg-crimson-threat/10 border border-crimson-threat/30 flex items-start gap-2.5 text-xs sm:text-sm text-crimson-threat">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}

        <Input
          label="Email Address"
          type="email"
          required
          autoComplete="email"
          placeholder="you@organization.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          leftIcon={<Mail className="w-4 h-4" />}
        />

        <div className="space-y-1.5">
          <Input
            label="Password"
            type={showPassword ? 'text' : 'password'}
            required
            autoComplete="current-password"
            placeholder="Enter your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            leftIcon={<Lock className="w-4 h-4" />}
            rightIcon={
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="text-text-muted hover:text-text-primary transition-colors focus:outline-none"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            }
          />
          <div className="flex justify-end pt-0.5">
            <Link
              to="/forgot-password"
              className="text-xs font-medium text-violet-intelligence hover:underline"
            >
              Forgot Password?
            </Link>
          </div>
        </div>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          className="w-full mt-2"
          isLoading={loading}
        >
          Sign In
        </Button>

        <div className="text-center pt-4 border-t border-border-subtle text-xs sm:text-sm text-text-secondary">
          <span>New to KRONOS? </span>
          <Link to="/register" className="text-violet-intelligence hover:underline font-semibold">
            Create Account
          </Link>
        </div>
      </form>
    </AuthLayout>
  )
}
