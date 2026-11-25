import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Mail, Lock, Shield, AlertCircle, ArrowRight, Eye, EyeOff } from 'lucide-react'
import { AuthLayout } from './AuthLayout'
import { Input } from '@/components/ui/Input'
import { Button } from '@/components/ui/Button'
import { registerApi } from '@/services/api/auth'

export const RegisterPage: React.FC = () => {
  const navigate = useNavigate()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [role, setRole] = useState<'analyst' | 'admin' | 'viewer'>('analyst')
  const [loading, setLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [canContinueVerify, setCanContinueVerify] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)
    setCanContinueVerify(false)

    if (password !== confirmPassword) {
      setErrorMessage('Passwords do not match.')
      return
    }

    if (password.length < 8) {
      setErrorMessage('Password must be at least 8 characters long.')
      return
    }

    setLoading(true)
    try {
      const res = await registerApi({
        email,
        password,
        confirm_password: confirmPassword,
        role,
      })
      navigate('/verify-otp', {
        state: {
          email: res.email || email,
          cooldown_seconds: res.cooldown_seconds ?? 60,
          notice:
            res.delivery_note ||
            'A verification code was submitted via Gmail SMTP. Check your Inbox, Spam, or Promotions folders.',
        },
      })
    } catch (err: any) {
      const msg = err.message || 'Registration failed'
      setErrorMessage(msg)
      if (
        msg.toLowerCase().includes('unverified') ||
        msg.toLowerCase().includes('awaiting verification') ||
        msg.toLowerCase().includes('wait ')
      ) {
        setCanContinueVerify(true)
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout
      title="Create Account"
      subtitle="Register an account and verify your email with a one-time passcode"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMessage && (
          <div className="p-3.5 rounded-xl bg-crimson-threat/10 border border-crimson-threat/30 space-y-2 text-xs sm:text-sm text-crimson-threat">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
            {canContinueVerify && email.trim() && (
              <div className="pt-1">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    navigate('/verify-otp', {
                      state: {
                        email: email.trim(),
                        notice: 'Continue email verification below or resend a fresh OTP.',
                      },
                    })
                  }
                  rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                >
                  Continue Email Verification
                </Button>
              </div>
            )}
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
          <label className="text-xs font-mono text-text-secondary uppercase tracking-wider flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5 text-violet-intelligence" />
            <span>Account Role</span>
          </label>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'viewer', desc: 'Read only' },
                { id: 'analyst', desc: 'Monitor & respond' },
                { id: 'admin', desc: 'Full control' },
              ] as const
            ).map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setRole(r.id)}
                className={`py-2 px-2 rounded-lg border text-center transition-all ${
                  role === r.id
                    ? 'bg-violet-intelligence/12 border-violet-intelligence text-violet-intelligence font-semibold'
                    : 'bg-canvas-secondary border-border-subtle text-text-secondary hover:text-text-primary'
                }`}
              >
                <div className="text-xs font-mono uppercase">{r.id}</div>
                <div className="text-[10px] text-text-muted">{r.desc}</div>
              </button>
            ))}
          </div>
        </div>

        <Input
          label="Password (min 8 characters)"
          type={showPassword ? 'text' : 'password'}
          required
          autoComplete="new-password"
          placeholder="Create a strong password"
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

        <Input
          label="Confirm Password"
          type={showPassword ? 'text' : 'password'}
          required
          autoComplete="new-password"
          placeholder="Re-enter your password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          leftIcon={<Lock className="w-4 h-4" />}
        />

        <Button
          type="submit"
          variant="primary"
          size="lg"
          className="w-full mt-2"
          isLoading={loading}
        >
          Create Account &amp; Send OTP
        </Button>

        <div className="text-center pt-4 border-t border-border-subtle text-xs sm:text-sm text-text-secondary">
          <span>Already have an account? </span>
          <Link to="/login" className="text-violet-intelligence hover:underline font-semibold">
            Sign In
          </Link>
        </div>
      </form>
    </AuthLayout>
  )
}
