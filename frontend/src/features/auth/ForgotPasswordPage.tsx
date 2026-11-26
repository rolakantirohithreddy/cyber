import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AlertCircle, ArrowRight, CheckCircle2, Mail } from 'lucide-react'
import { AuthLayout } from './AuthLayout'
import { Input } from '@/components/ui/Input'
import { Button } from '@/components/ui/Button'
import { forgotPasswordApi } from '@/services/api/auth'

export const ForgotPasswordPage: React.FC = () => {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [sentMessage, setSentMessage] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)
    setSentMessage(null)

    if (!email.trim()) {
      setErrorMessage('Please enter your account email address.')
      return
    }

    setLoading(true)
    try {
      const res = await forgotPasswordApi(email.trim())
      setSentMessage(
        res.message || 'If the account exists, a password reset code was dispatched via Gmail SMTP.'
      )
    } catch (err: any) {
      const detail = err?.response?.data?.detail
      setErrorMessage(typeof detail === 'string' ? detail : 'Could not send reset code.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="Request a secure 6-digit recovery code sent to your verified email."
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-crimson-threat/10 border border-crimson-threat/30 text-xs sm:text-sm text-crimson-threat"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}

        {sentMessage && (
          <div
            role="status"
            className="p-4 rounded-2xl bg-prism-mint/15 border border-prism-mint/35 text-xs sm:text-sm text-emerald-signal space-y-3"
          >
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{sentMessage}</span>
            </div>
            <Button
              type="button"
              variant="mint"
              size="sm"
              className="w-full"
              rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
              onClick={() => navigate('/reset-password', { state: { email: email.trim() } })}
            >
              Enter Code &amp; Choose New Password
            </Button>
          </div>
        )}

        <Input
          id="forgot-email"
          name="email"
          type="email"
          label="Account Email Address"
          placeholder="you@organization.com"
          autoComplete="email"
          leftIcon={<Mail className="w-4 h-4" />}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />

        <Button
          type="submit"
          variant="primary"
          size="lg"
          isLoading={loading}
          className="w-full"
        >
          Send Reset Code
        </Button>

        <div className="flex items-center justify-between pt-1 text-xs sm:text-sm">
          <Link
            to="/reset-password"
            state={{ email: email.trim() }}
            className="font-semibold text-violet-intelligence hover:underline"
          >
            Already have a reset code?
          </Link>
          <Link to="/login" className="text-text-secondary hover:text-text-primary font-medium">
            Back to Sign In
          </Link>
        </div>
      </form>
    </AuthLayout>
  )
}
