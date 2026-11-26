import React, { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { AlertCircle, CheckCircle2, MailCheck, RefreshCw } from 'lucide-react'
import { AuthLayout } from './AuthLayout'
import { Input } from '@/components/ui/Input'
import { Button } from '@/components/ui/Button'
import { resendOtpApi, verifyOtpApi } from '@/services/api/auth'

export const OTPVerifyPage: React.FC = () => {
  const location = useLocation()
  const navigate = useNavigate()
  const state =
    (location.state as {
      email?: string
      notice?: string
      deliveryFailed?: boolean
      cooldown_seconds?: number
    } | null) || null

  const [email, setEmail] = useState(state?.email || '')
  const [digits, setDigits] = useState<string[]>(['', '', '', '', '', ''])
  const [loading, setLoading] = useState(false)
  const [resending, setResending] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [infoNotice, setInfoNotice] = useState<string | null>(
    state?.notice || 'Enter the 6-digit verification code sent via Gmail SMTP.'
  )
  const [deliveryFailed, setDeliveryFailed] = useState(Boolean(state?.deliveryFailed))
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [secondsRemaining, setSecondsRemaining] = useState(600)
  const [resendCooldown, setResendCooldown] = useState(
    state?.email ? state?.cooldown_seconds ?? 60 : 0
  )

  const inputRefs = useRef<Array<HTMLInputElement | null>>([])

  useEffect(() => {
    const timer = setInterval(() => {
      setSecondsRemaining((prev) => (prev > 0 ? prev - 1 : 0))
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0))
    }, 1000)
    return () => clearInterval(timer)
  }, [])

  const otpCode = digits.join('')
  const isExpired = secondsRemaining === 0

  const formatTimer = (sec: number) => {
    const mins = Math.floor(sec / 60)
    const secs = sec % 60
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`
  }

  const handleDigitChange = (index: number, raw: string) => {
    const cleaned = raw.replace(/\D/g, '')
    if (!cleaned) {
      const next = [...digits]
      next[index] = ''
      setDigits(next)
      return
    }
    if (cleaned.length > 1) {
      const sliced = cleaned.slice(0, 6).split('')
      const next = ['', '', '', '', '', '']
      sliced.forEach((ch, idx) => {
        next[idx] = ch
      })
      setDigits(next)
      inputRefs.current[Math.min(5, sliced.length - 1)]?.focus()
      return
    }
    const next = [...digits]
    next[index] = cleaned
    setDigits(next)
    if (index < 5) {
      inputRefs.current[index + 1]?.focus()
    }
  }

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus()
    } else if (e.key === 'ArrowLeft' && index > 0) {
      inputRefs.current[index - 1]?.focus()
    } else if (e.key === 'ArrowRight' && index < 5) {
      inputRefs.current[index + 1]?.focus()
    }
  }

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)
    setSuccessMessage(null)

    if (!email.trim()) {
      setErrorMessage('Please enter your registered email address.')
      return
    }
    if (isExpired) {
      setErrorMessage('Your verification code expired. Click Resend Code to request a new one.')
      return
    }
    if (otpCode.length !== 6) {
      setErrorMessage('Please enter all 6 digits of your verification code.')
      return
    }

    setLoading(true)
    try {
      await verifyOtpApi(email.trim(), otpCode)
      setSuccessMessage('Email verified! Redirecting to Sign In...')
      setTimeout(() => {
        navigate('/login', {
          replace: true,
          state: {
            verifiedMessage: 'Account verified successfully. Sign in to launch KRONOS PRISM.',
            prefillEmail: email.trim(),
          },
        })
      }, 900)
    } catch (err: any) {
      const detail = err?.response?.data?.detail
      setErrorMessage(typeof detail === 'string' ? detail : 'Invalid or expired OTP code.')
    } finally {
      setLoading(false)
    }
  }

  const handleResend = async () => {
    if (!email.trim()) {
      setErrorMessage('Enter your email address before requesting a new verification code.')
      return
    }
    setResending(true)
    setErrorMessage(null)
    setDeliveryFailed(false)
    try {
      const res = await resendOtpApi(email.trim())
      setSecondsRemaining(600)
      setResendCooldown(res.cooldown_seconds ?? 60)
      if (res.delivery_status === 'failed') {
        setDeliveryFailed(true)
        setInfoNotice(`Email delivery reported an error: ${res.delivery_note || 'SMTP failure'}`)
      } else {
        setInfoNotice(res.message || 'A fresh 6-digit code was sent via Gmail SMTP.')
      }
    } catch (err: any) {
      const detail = err?.response?.data?.detail
      setErrorMessage(typeof detail === 'string' ? detail : 'Could not resend verification code.')
    } finally {
      setResending(false)
    }
  }

  return (
    <AuthLayout
      title="Verify your email"
      subtitle="Enter the 6-digit verification code delivered to your email inbox."
    >
      <form onSubmit={handleVerify} className="space-y-5">
        {infoNotice && (
          <div
            role="status"
            className={
              deliveryFailed
                ? 'flex items-start gap-2.5 p-3.5 rounded-2xl bg-prism-peach/22 border border-prism-peach/50 text-xs sm:text-sm text-amber-warning'
                : 'flex items-start gap-2.5 p-3.5 rounded-2xl bg-prism-violet/10 border border-prism-violet/25 text-xs sm:text-sm text-text-primary'
            }
          >
            <MailCheck className="w-4 h-4 shrink-0 mt-0.5 text-violet-intelligence" />
            <span>{infoNotice}</span>
          </div>
        )}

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
          id="otp-email"
          name="email"
          type="email"
          label="Registered Email Address"
          placeholder="you@organization.com"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-text-secondary">6-Digit Passcode</span>
            <span className="font-mono text-text-muted">
              {isExpired ? 'Expired' : `Expires in ${formatTimer(secondsRemaining)}`}
            </span>
          </div>

          <div className="grid grid-cols-6 gap-2 sm:gap-2.5">
            {digits.map((d, idx) => (
              <input
                key={idx}
                ref={(el) => {
                  inputRefs.current[idx] = el
                }}
                type="text"
                inputMode="numeric"
                maxLength={6}
                aria-label={`OTP digit ${idx + 1}`}
                value={d}
                onChange={(e) => handleDigitChange(idx, e.target.value)}
                onKeyDown={(e) => handleKeyDown(idx, e)}
                className="h-12 text-center font-mono text-lg font-bold rounded-xl border border-border-subtle bg-canvas-secondary/60 text-text-primary focus:outline-none focus:ring-2 focus:ring-prism-violet/45 focus:border-prism-violet transition-all"
              />
            ))}
          </div>
        </div>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          isLoading={loading}
          disabled={otpCode.length !== 6 || isExpired}
          className="w-full"
        >
          Verify &amp; Continue
        </Button>

        <div className="flex items-center justify-between pt-2 text-xs sm:text-sm">
          <button
            type="button"
            disabled={resending || resendCooldown > 0}
            onClick={handleResend}
            className="inline-flex items-center gap-1.5 font-semibold text-violet-intelligence hover:underline disabled:opacity-50 disabled:no-underline"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${resending ? 'animate-spin' : ''}`} />
            {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend verification code'}
          </button>

          <Link to="/login" className="text-text-secondary hover:text-text-primary font-medium">
            Back to Sign In
          </Link>
        </div>
      </form>
    </AuthLayout>
  )
}
