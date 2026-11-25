import React, { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { AlertCircle, CheckCircle2, RefreshCw, MailCheck } from 'lucide-react'
import { AuthLayout } from './AuthLayout'
import { Input } from '@/components/ui/Input'
import { Button } from '@/components/ui/Button'
import { resendOtpApi, verifyOtpApi } from '@/services/api/auth'

export const OTPVerifyPage: React.FC = () => {
  const location = useLocation()
  const navigate = useNavigate()
  const state = (location.state as { email?: string; notice?: string; cooldown_seconds?: number } | null) || null

  const [email, setEmail] = useState(state?.email || '')
  const [digits, setDigits] = useState<string[]>(['', '', '', '', '', ''])
  const [loading, setLoading] = useState(false)
  const [resending, setResending] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [infoNotice, setInfoNotice] = useState<string | null>(
    state?.notice || 'Enter the 6-digit code sent via Gmail SMTP. Check Inbox, Spam, and Promotions.'
  )
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [secondsRemaining, setSecondsRemaining] = useState(600)
  const [resendCooldown, setResendCooldown] = useState(state?.email ? (state?.cooldown_seconds ?? 60) : 0)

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
      const focusIdx = Math.min(5, sliced.length - 1)
      inputRefs.current[focusIdx]?.focus()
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
    setInfoNotice(null)
    setSuccessMessage(null)

    if (isExpired) {
      setErrorMessage('Verification code has expired. Please request a fresh code.')
      return
    }
    if (otpCode.length !== 6) {
      setErrorMessage('Please enter all 6 digits of your verification code.')
      return
    }

    setLoading(true)
    try {
      await verifyOtpApi(email, otpCode)
      setSuccessMessage('Email verified successfully! Redirecting to Sign In...')
      setTimeout(() => {
        navigate('/login', {
          state: { notice: 'Email verified successfully. Sign in to launch KRONOS.' },
        })
      }, 1000)
    } catch (err: any) {
      const msg = err.message || 'Verification failed'
      setErrorMessage(msg)
      if (msg.toLowerCase().includes('invalidated')) {
        setDigits(['', '', '', '', '', ''])
        setResendCooldown(0)
      }
    } finally {
      setLoading(false)
    }
  }

  const handleResend = async () => {
    if (!email.trim()) {
      setErrorMessage('Please provide your account email address first.')
      return
    }
    setErrorMessage(null)
    setInfoNotice(null)
    setSuccessMessage(null)
    setResending(true)
    try {
      const res = await resendOtpApi(email)
      setSecondsRemaining(600)
      setResendCooldown(res.cooldown_seconds ?? 60)
      setDigits(['', '', '', '', '', ''])
      setSuccessMessage(
        res.delivery_note ||
          'Fresh verification email accepted by Gmail SMTP. Check Inbox, Spam, or Promotions folders.'
      )
      inputRefs.current[0]?.focus()
    } catch (err: any) {
      setErrorMessage(err.message || 'Could not resend verification code.')
    } finally {
      setResending(false)
    }
  }

  return (
    <AuthLayout
      title="Verify Your Email"
      subtitle="Enter the 6-digit verification passcode sent to your email"
    >
      <form onSubmit={handleVerify} className="space-y-4">
        {infoNotice && !errorMessage && !successMessage && (
          <div className="p-3.5 rounded-xl bg-cyan-electric/10 border border-cyan-electric/30 flex items-start gap-2.5 text-xs sm:text-sm text-text-primary">
            <MailCheck className="w-4 h-4 shrink-0 mt-0.5 text-cyan-electric" />
            <span>{infoNotice}</span>
          </div>
        )}

        {errorMessage && (
          <div className="p-3.5 rounded-xl bg-crimson-threat/10 border border-crimson-threat/30 flex items-start gap-2.5 text-xs sm:text-sm text-crimson-threat leading-relaxed">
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
          label="Email Address"
          type="email"
          required
          placeholder="you@organization.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />

        <div className="space-y-2">
          <label className="text-xs font-mono text-text-secondary uppercase tracking-wider block">
            6-Digit Verification Code
          </label>
          <div className="grid grid-cols-6 gap-2">
            {digits.map((digit, idx) => (
              <input
                key={idx}
                ref={(el) => {
                  inputRefs.current[idx] = el
                }}
                type="text"
                inputMode="numeric"
                autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                aria-label={`OTP digit ${idx + 1}`}
                maxLength={6}
                value={digit}
                onChange={(e) => handleDigitChange(idx, e.target.value)}
                onKeyDown={(e) => handleKeyDown(idx, e)}
                className="h-12 w-full rounded-lg bg-canvas-secondary border border-border-subtle text-center font-mono text-lg font-bold text-text-primary focus:outline-none focus:border-violet-intelligence focus:ring-2 focus:ring-violet-intelligence/30 transition-colors"
              />
            ))}
          </div>

          <div className="flex items-center justify-between text-xs font-mono text-text-muted pt-1">
            <span>
              {isExpired ? (
                <strong className="text-crimson-threat">Code expired — request a new one</strong>
              ) : (
                <>
                  Expires in: <strong className="text-violet-intelligence">{formatTimer(secondsRemaining)}</strong>
                </>
              )}
            </span>
            <span>Max 5 attempts</span>
          </div>
        </div>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          className="w-full mt-2"
          isLoading={loading}
          disabled={loading || isExpired || otpCode.length !== 6}
        >
          Confirm Verification
        </Button>

        <div className="flex items-center justify-between pt-3 border-t border-border-subtle text-xs sm:text-sm">
          <button
            type="button"
            onClick={handleResend}
            disabled={resending || resendCooldown > 0}
            className="flex items-center gap-1.5 text-violet-intelligence hover:underline font-medium disabled:opacity-45 disabled:no-underline"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${resending ? 'animate-spin' : ''}`} />
            <span>{resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend Code'}</span>
          </button>
          <Link to="/login" className="text-text-secondary hover:text-text-primary font-medium">
            Back to Sign In
          </Link>
        </div>
      </form>
    </AuthLayout>
  )
}
