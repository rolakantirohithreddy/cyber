import React, { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { AlertCircle, CheckCircle2, Eye, EyeOff, KeyRound } from 'lucide-react'
import { AuthLayout } from './AuthLayout'
import { Input } from '@/components/ui/Input'
import { Button } from '@/components/ui/Button'
import { resetPasswordApi } from '@/services/api/auth'

export const ResetPasswordPage: React.FC = () => {
  const location = useLocation()
  const navigate = useNavigate()
  const state = (location.state as { email?: string } | null) || null

  const [email, setEmail] = useState(state?.email || '')
  const [otpCode, setOtpCode] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [touched, setTouched] = useState<{ password?: boolean; confirm?: boolean }>({})
  const [loading, setLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setTouched({ password: true, confirm: true })
    setErrorMessage(null)
    setSuccessMessage(null)

    if (!email.trim() || otpCode.trim().length < 6) {
      setErrorMessage('Enter your registered email address and the 6-digit recovery code.')
      return
    }
    if (newPassword.length < 8) {
      setErrorMessage('New password must contain at least 8 characters.')
      return
    }
    if (newPassword !== confirmPassword) {
      setErrorMessage('New password and confirmation do not match.')
      return
    }

    setLoading(true)
    try {
      await resetPasswordApi(email.trim(), otpCode.trim(), newPassword)
      setSuccessMessage('Password updated successfully! Redirecting to Sign In...')
      setTimeout(() => {
        navigate('/login', {
          replace: true,
          state: {
            verifiedMessage: 'Password updated. Sign in with your new credentials.',
            prefillEmail: email.trim(),
          },
        })
      }, 900)
    } catch (err: any) {
      const detail = err?.response?.data?.detail
      setErrorMessage(typeof detail === 'string' ? detail : 'Invalid code or unable to update password.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout
      title="Set a new password"
      subtitle="Enter the 6-digit recovery code sent to your email along with your new password."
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

        {successMessage && (
          <div
            role="status"
            className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-prism-mint/16 border border-prism-mint/35 text-xs sm:text-sm text-emerald-signal"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{successMessage}</span>
          </div>
        )}

        <Input
          id="reset-email"
          name="email"
          type="email"
          label="Email Address"
          placeholder="you@organization.com"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />

        <Input
          id="reset-otp"
          name="otp"
          type="text"
          inputMode="numeric"
          maxLength={6}
          label="6-Digit Recovery Code"
          placeholder="123456"
          className="font-mono tracking-widest"
          leftIcon={<KeyRound className="w-4 h-4" />}
          value={otpCode}
          onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          required
        />

        <Input
          id="reset-new-password"
          name="new-password"
          type={showPassword ? 'text' : 'password'}
          label="New Password"
          placeholder="At least 8 characters"
          autoComplete="new-password"
          minLength={8}
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          onBlur={() => setTouched((t) => ({ ...t, password: true }))}
          error={touched.password && newPassword.length < 8 ? 'Must be at least 8 characters.' : undefined}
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

        <Input
          id="reset-confirm-password"
          name="confirm-password"
          type={showConfirm ? 'text' : 'password'}
          label="Confirm New Password"
          placeholder="Re-enter your new password"
          autoComplete="new-password"
          minLength={8}
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          onBlur={() => setTouched((t) => ({ ...t, confirm: true }))}
          error={
            touched.confirm && confirmPassword !== newPassword
              ? 'Passwords do not match.'
              : undefined
          }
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

        <Button
          type="submit"
          variant="primary"
          size="lg"
          isLoading={loading}
          className="w-full"
        >
          Update Password
        </Button>

        <div className="flex items-center justify-between pt-1 text-xs sm:text-sm">
          <Link to="/forgot-password" className="text-violet-intelligence hover:underline font-medium">
            Request another code
          </Link>
          <Link to="/login" className="text-text-secondary hover:text-text-primary font-medium">
            Back to Sign In
          </Link>
        </div>
      </form>
    </AuthLayout>
  )
}
