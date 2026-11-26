import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, AlertCircle, Check, ArrowRight, ShieldCheck } from 'lucide-react'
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
  const [showConfirm, setShowConfirm] = useState(false)
  const [touched, setTouched] = useState<{ email?: boolean; password?: boolean; confirm?: boolean }>({})
  const [loading, setLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const hasMinLength = password.length >= 8
  const hasLetter = /[A-Za-z]/.test(password)
  const hasDigit = /\d/.test(password)
  const passwordsMatch = Boolean(password && password === confirmPassword)

  const emailInvalid = Boolean(touched.email && (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())))
  const passwordInvalid = Boolean(touched.password && !hasMinLength)
  const confirmInvalid = Boolean(touched.confirm && password !== confirmPassword)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setTouched({ email: true, password: true, confirm: true })
    setErrorMessage(null)

    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErrorMessage('Please enter a valid email address.')
      return
    }
    if (!hasMinLength) {
      setErrorMessage('Password must be at least 8 characters long.')
      return
    }
    if (password !== confirmPassword) {
      setErrorMessage('Passwords do not match. Please verify both fields.')
      return
    }

    setLoading(true)
    try {
      const res = await registerApi({
        email: email.trim(),
        password,
        confirm_password: confirmPassword,
      })

      const notice =
        res.delivery_status === 'failed'
          ? `Account created, but email delivery reported an issue: ${res.delivery_note || 'SMTP delivery failed.'}`
          : res.recovery_mode
          ? 'This unverified email already existed. A fresh verification OTP was sent via Gmail SMTP.'
          : res.message || 'Verification code sent to your inbox.'

      navigate('/verify-otp', {
        state: {
          email: res.email || email.trim(),
          notice,
          deliveryFailed: res.delivery_status === 'failed',
          cooldown_seconds: res.cooldown_seconds ?? 60,
        },
      })
    } catch (err: any) {
      const detail = err?.response?.data?.detail
      setErrorMessage(typeof detail === 'string' ? detail : err?.message || 'Registration failed.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Verify your email address via one-time passcode to launch your KRONOS PRISM console."
    >
      <form onSubmit={handleSubmit} method="post" action="#" className="space-y-4">
        {errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-crimson-threat/10 border border-crimson-threat/30 text-xs sm:text-sm text-crimson-threat"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}

        <Input
          id="reg-email"
          name="email"
          type="email"
          label="Email Address"
          placeholder="you@organization.com"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          onBlur={() => setTouched((t) => ({ ...t, email: true }))}
          error={emailInvalid ? 'Please enter a valid email address.' : undefined}
          required
        />

        <Input
          id="reg-password"
          name="new-password"
          type={showPassword ? 'text' : 'password'}
          label="Password"
          placeholder="At least 8 characters"
          autoComplete="new-password"
          minLength={8}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          onBlur={() => setTouched((t) => ({ ...t, password: true }))}
          error={passwordInvalid ? 'Password must contain at least 8 characters.' : undefined}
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

        {/* Friendly Password Guidance */}
        <div className="p-3 rounded-2xl bg-canvas-secondary border border-border-subtle space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
            Password Guidance
          </p>
          <div className="grid grid-cols-2 gap-1.5 text-xs">
            <span className={hasMinLength ? 'text-emerald-signal flex items-center gap-1.5 font-medium' : 'text-text-muted flex items-center gap-1.5'}>
              <Check className="w-3.5 h-3.5" /> 8+ characters
            </span>
            <span className={hasLetter && hasDigit ? 'text-emerald-signal flex items-center gap-1.5 font-medium' : 'text-text-muted flex items-center gap-1.5'}>
              <Check className="w-3.5 h-3.5" /> Letters &amp; numbers
            </span>
          </div>
        </div>

        <Input
          id="reg-confirm"
          name="confirm-password"
          type={showConfirm ? 'text' : 'password'}
          label="Confirm Password"
          placeholder="Re-enter your password"
          autoComplete="new-password"
          minLength={8}
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          onBlur={() => setTouched((t) => ({ ...t, confirm: true }))}
          error={confirmInvalid ? 'Confirmation does not match password.' : undefined}
          hint={!confirmInvalid && passwordsMatch ? 'Passwords match.' : undefined}
          required
          rightIcon={
            <button
              type="button"
              onClick={() => setShowConfirm((v) => !v)}
              aria-label={showConfirm ? 'Hide confirmation password' : 'Show confirmation password'}
              aria-pressed={showConfirm}
              className="p-1 text-text-muted hover:text-text-primary transition-colors"
            >
              {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          }
        />

        <div className="flex items-center gap-2 text-xs text-text-secondary pt-0.5">
          <ShieldCheck className="w-4 h-4 text-emerald-signal shrink-0" />
          <span>New accounts receive a 6-digit verification code via Gmail SMTP.</span>
        </div>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          isLoading={loading}
          className="w-full"
          rightIcon={<ArrowRight className="w-4 h-4" />}
        >
          Create Account
        </Button>

        <p className="text-center text-xs sm:text-sm text-text-secondary pt-1">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-violet-intelligence hover:underline">
            Sign in
          </Link>
        </p>
      </form>
    </AuthLayout>
  )
}
