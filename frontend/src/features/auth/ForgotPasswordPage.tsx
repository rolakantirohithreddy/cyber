import React, { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Mail, KeyRound, Lock, AlertCircle, CheckCircle2, RefreshCw, Eye, EyeOff } from 'lucide-react'
import { AuthLayout } from './AuthLayout'
import { Input } from '@/components/ui/Input'
import { Button } from '@/components/ui/Button'
import { forgotPasswordApi, resetPasswordApi } from '@/services/api/auth'

export const ForgotPasswordPage: React.FC = () => {
  const navigate = useNavigate()

  const [step, setStep] = useState<'request' | 'reset'>('request')
  const [email, setEmail] = useState('')
  const [otpCode, setOtpCode] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [resending, setResending] = useState(false)
  const [resendCooldown, setResendCooldown] = useState(0)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  useEffect(() => {
    const t = setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0))
    }, 1000)
    return () => clearInterval(t)
  }, [])

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)
    setSuccessMessage(null)
    setLoading(true)
    try {
      await forgotPasswordApi(email)
      setStep('reset')
      setResendCooldown(60)
      setSuccessMessage('If that account is registered, a recovery code was submitted via Gmail SMTP. Check Inbox and Spam.')
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to request reset code')
    } finally {
      setLoading(false)
    }
  }

  const handleResendRecoveryOtp = async () => {
    setErrorMessage(null)
    setSuccessMessage(null)
    setResending(true)
    try {
      await forgotPasswordApi(email)
      setResendCooldown(60)
      setSuccessMessage('A fresh recovery code was submitted if the account is registered.')
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to resend recovery code')
    } finally {
      setResending(false)
    }
  }

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)

    if (newPassword !== confirmPassword) {
      setErrorMessage('Passwords do not match.')
      return
    }

    if (newPassword.length < 8) {
      setErrorMessage('Password must be at least 8 characters long.')
      return
    }

    setLoading(true)
    try {
      await resetPasswordApi(email, otpCode, newPassword)
      setSuccessMessage('Password updated successfully! Redirecting to Sign In...')
      setTimeout(() => {
        navigate('/login', {
          state: { notice: 'Password updated successfully. Sign in with your new password.' },
        })
      }, 1000)
    } catch (err: any) {
      setErrorMessage(err.message || 'Password reset failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout
      title={step === 'request' ? 'Forgot Password' : 'Reset Password'}
      subtitle={
        step === 'request'
          ? 'Enter your email address to receive a one-time recovery code'
          : 'Enter the 6-digit recovery code and choose a new password'
      }
    >
      {step === 'request' ? (
        <form onSubmit={handleRequestOtp} className="space-y-4">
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
            placeholder="you@organization.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            leftIcon={<Mail className="w-4 h-4" />}
          />

          <Button type="submit" variant="primary" size="lg" className="w-full mt-2" isLoading={loading}>
            Send Recovery Code
          </Button>

          <div className="text-center pt-3 border-t border-border-subtle text-xs sm:text-sm">
            <Link to="/login" className="text-violet-intelligence hover:underline font-medium">
              Back to Sign In
            </Link>
          </div>
        </form>
      ) : (
        <form onSubmit={handleResetPassword} className="space-y-4">
          {errorMessage && (
            <div className="p-3.5 rounded-xl bg-crimson-threat/10 border border-crimson-threat/30 flex items-start gap-2.5 text-xs sm:text-sm text-crimson-threat">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {successMessage && (
            <div className="p-3.5 rounded-xl bg-emerald-signal/10 border border-emerald-signal/30 flex items-start gap-2.5 text-xs sm:text-sm text-emerald-signal">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{successMessage}</span>
            </div>
          )}

          <Input
            label="Recovery Code (6 Digits)"
            type="text"
            required
            maxLength={6}
            placeholder="123456"
            value={otpCode}
            onChange={(e) => setOtpCode(e.target.value.trim())}
            tabular={true}
            leftIcon={<KeyRound className="w-4 h-4 text-violet-intelligence" />}
          />

          <Input
            label="New Password"
            type={showPassword ? 'text' : 'password'}
            required
            placeholder="Minimum 8 characters"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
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
            label="Confirm New Password"
            type={showPassword ? 'text' : 'password'}
            required
            placeholder="Re-enter your new password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            leftIcon={<Lock className="w-4 h-4" />}
          />

          <Button type="submit" variant="primary" size="lg" className="w-full mt-2" isLoading={loading}>
            Update Password
          </Button>

          <div className="flex items-center justify-between pt-3 border-t border-border-subtle text-xs sm:text-sm">
            <button
              type="button"
              onClick={handleResendRecoveryOtp}
              disabled={resending || resendCooldown > 0}
              className="flex items-center gap-1.5 text-violet-intelligence hover:underline font-medium disabled:opacity-45 disabled:no-underline"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${resending ? 'animate-spin' : ''}`} />
              <span>{resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend Code'}</span>
            </button>
            <button
              type="button"
              onClick={() => setStep('request')}
              className="text-text-secondary hover:text-text-primary font-medium"
            >
              Change Email
            </button>
          </div>
        </form>
      )}
    </AuthLayout>
  )
}
