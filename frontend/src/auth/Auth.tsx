import { useEffect, useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { request } from '../api/client'
import { useSession } from '../state'
import './auth.css'

type Screen =
  | 'login'
  | 'register'
  | 'verify-otp'
  | 'forgot-password'
  | 'reset-password'
type IconName =
  | 'key'
  | 'user'
  | 'mail'
  | 'lock'
  | 'eye'
  | 'hidden'
  | 'grid'
  | 'back'
  | 'check'
type AuthReply = {
  authenticated?: boolean
  retryAfterSeconds?: number
  deliveryNote?: string
  deliveryStatus?: string
}
type FieldErrors = Partial<
  Record<'email' | 'password' | 'confirm' | 'code' | 'fullName', string>
>

const pending = { registrationEmail: '', recoveryEmail: '', resendUntil: 0 }

const screens: Record<
  Screen,
  { title: string; sub: string; action: string; icon: IconName }
> = {
  login: {
    title: 'Welcome back.',
    sub: 'Sign in to your KRONOS workspace.',
    action: 'Sign In',
    icon: 'key',
  },
  register: {
    title: 'Create your KRONOS account.',
    sub: 'Set up operator access for IoT anomaly detection, TreeSHAP explanations and human-controlled incident response.',
    action: 'Create Account',
    icon: 'user',
  },
  'verify-otp': {
    title: 'Verify your email.',
    sub: 'Enter the six-digit registration code.',
    action: 'Verify email',
    icon: 'mail',
  },
  'forgot-password': {
    title: 'Forgot your password?',
    sub: 'Enter your account email to request recovery instructions.',
    action: 'Request recovery',
    icon: 'key',
  },
  'reset-password': {
    title: 'Choose a new password.',
    sub: 'Use your recovery code or the link from your email.',
    action: 'Reset password',
    icon: 'lock',
  },
}

function Glyph({ name, size = 20 }: { name: IconName; size?: number }) {
  const paths: Record<IconName, React.ReactNode> = {
    key: (
      <>
        <circle cx="8" cy="15" r="4.25" />
        <path d="m11.1 11.9 8.6-8.6 2 2-2.5 2.5 1.5 1.5-2.4 2.4-1.4-1.4-3.8 3.7" />
      </>
    ),
    user: (
      <>
        <circle cx="9" cy="8" r="3.6" />
        <path d="M2.5 20v-1a6.5 6.5 0 0 1 11-4.6M18.5 11v7m-3.5-3.5h7" />
      </>
    ),
    mail: (
      <>
        <rect x="2.5" y="4.5" width="19" height="15" rx="3" />
        <path d="m4 6 8 6 8-6" />
      </>
    ),
    lock: (
      <>
        <rect x="4" y="10" width="16" height="11" rx="3" />
        <path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3" />
      </>
    ),
    eye: (
      <>
        <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
        <circle cx="12" cy="12" r="3" />
      </>
    ),
    hidden: (
      <>
        <path d="m3 3 18 18m-11-15.7a11.9 11.9 0 0 1 2-.3c6.4 0 10 7 10 7a19 19 0 0 1-3.2 4.1M6.1 6.9A18.6 18.6 0 0 0 2 12s3.5 7 10 7c1.6 0 3.1-.5 4.3-1.1" />
      </>
    ),
    grid: (
      <>
        <rect x="3" y="3" width="7" height="7" rx="1.6" />
        <rect x="14" y="3" width="7" height="7" rx="1.6" />
        <rect x="3" y="14" width="7" height="7" rx="1.6" />
        <rect x="14" y="14" width="7" height="7" rx="1.6" />
      </>
    ),
    back: (
      <>
        <path d="M20 12H4m7-7-7 7 7 7" />
      </>
    ),
    check: (
      <>
        <path d="m5 12 4.5 4.5L19 7" />
      </>
    ),
  }
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  )
}

const friendlyErrors: Record<string, string> = {
  OTP_EXPIRED: 'This code has expired. Request a new code and try again.',
  OTP_INVALID: 'That code was incorrect. Check all six digits and try again.',
  DELIVERY_FAILED:
    'The server could not send your email. Check the address and try again.',
  RATE_LIMITED: 'Too many attempts. Wait before trying again.',
}

function getError(thrown: unknown) {
  if (typeof thrown !== 'object' || thrown === null)
    return 'The request did not finish. Please try again.'
  const failure = thrown as { code?: string; message?: string }
  return (
    friendlyErrors[failure.code ?? ''] ||
    failure.message ||
    'The request did not finish. Please try again.'
  )
}

function maskEmail(email: string) {
  const [name, domain] = email.split('@')
  return domain ? name.slice(0, 1) + '••••@' + domain : ''
}

function passwordEvaluation(password: string) {
  const rules = [
    { id: 'len', label: '8+ characters', met: password.length >= 8 },
    {
      id: 'case',
      label: 'Upper & lowercase',
      met: /[a-z]/.test(password) && /[A-Z]/.test(password),
    },
    { id: 'num', label: 'Contains a number', met: /\d/.test(password) },
    {
      id: 'sym',
      label: 'Contains a symbol',
      met: /[^A-Za-z0-9]/.test(password),
    },
  ]
  const score = password ? rules.filter((r) => r.met).length : 0
  const label =
    score === 0
      ? 'Not set'
      : score === 1
        ? 'Weak'
        : score === 2
          ? 'Fair'
          : score === 3
            ? 'Good'
            : 'Strong'
  return { rules, score, label }
}

function RegistrationStepper({ step }: { step: 1 | 2 | 3 }) {
  const items = [
    { num: 1, label: 'Create account' },
    { num: 2, label: 'Verify email' },
    { num: 3, label: 'Sign in' },
  ]
  return (
    <ol className="au-stepper" aria-label="Account setup progress">
      {items.map((item) => {
        const cls =
          item.num < step ? 'done' : item.num === step ? 'active' : ''
        return (
          <li
            key={item.num}
            className={cls}
            aria-current={item.num === step ? 'step' : undefined}
          >
            <b>{item.num < step ? '✓' : item.num}</b>
            <span>{item.label}</span>
          </li>
        )
      })}
    </ol>
  )
}

function OtpField({
  value,
  onChange,
  error,
}: {
  value: string[]
  onChange: (v: string[]) => void
  error?: string
}) {
  const refs = useRef<(HTMLInputElement | null)[]>([])
  function fill(raw: string, at: number) {
    const digits = raw.replace(/\D/g, '')
    if (!digits) {
      const copy = [...value]
      copy[at] = ''
      onChange(copy)
      return
    }
    const start = digits.length >= 6 ? 0 : at
    const copy = [...value]
    const clipped = digits.slice(0, 6 - start)
    Array.from(clipped).forEach((digit, i) => {
      copy[start + i] = digit
    })
    onChange(copy)
    refs.current[Math.min(5, start + clipped.length)]?.focus()
  }
  function keyDown(e: KeyboardEvent<HTMLInputElement>, index: number) {
    if (e.key === 'Backspace' && !value[index] && index > 0) {
      e.preventDefault()
      const copy = [...value]
      copy[index - 1] = ''
      onChange(copy)
      refs.current[index - 1]?.focus()
    }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      refs.current[
        Math.max(0, Math.min(5, index + (e.key === 'ArrowLeft' ? -1 : 1)))
      ]?.focus()
    }
  }
  return (
    <fieldset className="au-code-group">
      <legend>Verification code</legend>
      <div className="au-code-row">
        {value.map((digit, index) => (
          <input
            key={index}
            ref={(el) => {
              refs.current[index] = el
            }}
            value={digit}
            type="text"
            inputMode="numeric"
            autoComplete={index === 0 ? 'one-time-code' : 'off'}
            aria-label={`Code digit ${index + 1} of 6`}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? 'au-code-error' : undefined}
            onFocus={(e) => e.currentTarget.select()}
            onKeyDown={(e) => keyDown(e, index)}
            onChange={(e) => fill(e.target.value, index)}
            onPaste={(e) => {
              e.preventDefault()
              fill(e.clipboardData.getData('text'), index)
            }}
          />
        ))}
      </div>
      {error && (
        <span className="au-field-error" id="au-code-error">
          {error}
        </span>
      )}
    </fieldset>
  )
}

function PasswordField({
  label,
  value,
  onChange,
  id,
  error,
  existing = false,
  guidance = false,
  showStrength = false,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  id: string
  error?: string
  existing?: boolean
  guidance?: boolean
  showStrength?: boolean
}) {
  const [visible, show] = useState(false)
  const strength = passwordEvaluation(value)
  return (
    <div className="au-field">
      <label htmlFor={id}>{label}</label>
      <div className="au-password">
        <input
          type={visible ? 'text' : 'password'}
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={existing ? 'current-password' : 'new-password'}
          required
          aria-invalid={Boolean(error)}
          aria-describedby={
            [
              error && id + '-error',
              (guidance || showStrength) && id + '-help',
            ]
              .filter(Boolean)
              .join(' ') || undefined
          }
          placeholder={
            existing
              ? 'Enter your password'
              : id === 'au-confirm'
                ? 'Repeat your password'
                : 'Minimum 8 characters'
          }
        />
        <button
          type="button"
          aria-label={(visible ? 'Hide ' : 'Show ') + label.toLowerCase()}
          aria-pressed={visible}
          onClick={() => show(!visible)}
        >
          <Glyph name={visible ? 'hidden' : 'eye'} size={18} />
        </button>
      </div>
      {showStrength ? (
        <div id={id + '-help'} className="au-strength" aria-live="polite">
          <div className="au-strength-head">
            <span>Password strength</span>
            <strong>{strength.label}</strong>
          </div>
          <div
            className={'au-strength-bar' + (strength.score ? ` s${strength.score}` : '')}
            aria-hidden="true"
          >
            <span />
            <span />
            <span />
            <span />
          </div>
          <ul className="au-rules">
            {strength.rules.map((r) => (
              <li key={r.id} className={r.met ? 'met' : ''}>
                <Glyph name="check" size={13} />
                {r.label}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        guidance && (
          <small id={id + '-help'}>
            Use at least 8 characters with mixed letters and numbers.
          </small>
        )
      )}
      {error && (
        <span id={id + '-error'} className="au-field-error">
          {error}
        </span>
      )}
    </div>
  )
}

function AuthenticationForm({ screen }: { screen: Screen }) {
  const { mode, refresh, enterPreview } = useSession()
  const navigate = useNavigate()
  const location = useLocation()
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState(() =>
    screen === 'verify-otp'
      ? pending.registrationEmail
      : screen === 'reset-password'
        ? pending.recoveryEmail
        : '',
  )
  const [fixedEmail] = useState(
    () => screen === 'verify-otp' && Boolean(pending.registrationEmail),
  )
  const [resetToken] = useState(() =>
    screen === 'reset-password'
      ? new URLSearchParams(location.hash.slice(1)).get('token') || ''
      : '',
  )
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [code, setCode] = useState<string[]>(['', '', '', '', '', ''])
  const [recoveryCode, setRecoveryCode] = useState('')
  const [remember, setRemember] = useState(false)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [notice, setNotice] = useState<string>(
    typeof location.state?.notice === 'string' ? location.state.notice : '',
  )
  const [failure, setFailure] = useState('')
  const [working, setWorking] = useState(false)
  const requestLock = useRef(false)
  const mounted = useRef(true)
  const [seconds, setSeconds] = useState(() =>
    Math.max(0, Math.ceil((pending.resendUntil - Date.now()) / 1000)),
  )
  const formRef = useRef<HTMLFormElement>(null)
  const { title, sub, action, icon } = screens[screen]
  const preview = mode === 'preview'
  const registration = screen === 'register'
  const reset = screen === 'reset-password'
  const verify = screen === 'verify-otp'
  const login = screen === 'login'
  const hasPassword = login || registration || reset
  const hasEmail = !fixedEmail && !(reset && resetToken)
  const supportsRemember =
    !preview && import.meta.env.VITE_AUTH_REMEMBER_SESSION === 'true'
  const fromVerification = Boolean(location.state && (location.state as { verifiedStep?: boolean }).verifiedStep)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  useEffect(() => {
    if (resetToken && location.hash)
      navigate('/reset-password', { replace: true, state: location.state })
  }, [location.hash, location.state, navigate, resetToken])

  useEffect(() => {
    if (!verify || pending.resendUntil <= Date.now()) return
    const interval = window.setInterval(() => {
      const left = Math.max(
        0,
        Math.ceil((pending.resendUntil - Date.now()) / 1000),
      )
      setSeconds(left)
      if (!left) window.clearInterval(interval)
    }, 500)
    return () => window.clearInterval(interval)
  }, [verify, seconds])

  function validate(resend = false) {
    const next: FieldErrors = {}
    if (
      (hasEmail || verify) &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
    )
      next.email = 'Enter a valid email address.'
    if (!resend) {
      if (hasPassword && !password) next.password = 'Enter a password.'
      else if ((registration || reset) && password.length < 8)
        next.password = 'Password must be at least 8 characters.'
      if ((registration || reset) && (!confirm || confirm !== password))
        next.confirm = 'Enter the same password in both fields.'
      if (verify && !/^\d{6}$/.test(code.join('')))
        next.code = 'Enter all six digits of your verification code.'
      if (reset && !resetToken && !recoveryCode.trim())
        next.code = 'Enter the recovery code from your email.'
    }
    setErrors(next)
    if (Object.keys(next).length) {
      window.requestAnimationFrame(() =>
        formRef.current
          ?.querySelector<HTMLInputElement>('[aria-invalid="true"]')
          ?.focus(),
      )
      return false
    }
    return true
  }

  function cooldown(secondsFromServer?: number) {
    const wait =
      Number.isFinite(secondsFromServer) && Number(secondsFromServer) >= 0
        ? Number(secondsFromServer)
        : 60
    pending.resendUntil = Date.now() + 1000 * wait
    setSeconds(Math.ceil(wait))
  }

  async function submit(e: FormEvent, resend = false) {
    e.preventDefault()
    if (requestLock.current || (resend && seconds > 0)) return
    setFailure('')
    setNotice('')
    if (!validate(resend)) return
    if (preview) {
      setNotice('Standalone preview disables live email registration requests.')
      return
    }
    requestLock.current = true
    setWorking(true)
    const address = email.trim()
    try {
      if (resend) {
        const result = await request<AuthReply>('resendOtp', { email: address })
        if (!mounted.current) return
        cooldown(result?.retryAfterSeconds)
        setNotice(
          result?.deliveryNote ||
            'A new verification code was accepted for delivery by SMTP. Check your inbox.',
        )
        setCode(['', '', '', '', '', ''])
      } else if (login) {
        await request('login', {
          email: address,
          password,
          ...(supportsRemember ? { remember } : {}),
        })
        if (!mounted.current) return
        await refresh()
        if (mounted.current) navigate('/app', { replace: true })
      } else if (registration) {
        const result = await request<AuthReply>('register', {
          email: address,
          password,
          confirmPassword: confirm,
          fullName: fullName.trim() || undefined,
        })
        if (!mounted.current) return
        pending.registrationEmail = address
        cooldown(result?.retryAfterSeconds)
        navigate('/verify-otp', {
          state: {
            notice:
              result?.deliveryNote ||
              'Verification code requested. Check your email and enter the 6-digit OTP.',
          },
        })
      } else if (verify) {
        const result = await request<AuthReply>('verifyOtp', {
          email: address,
          code: code.join(''),
        })
        if (!mounted.current) return
        pending.registrationEmail = ''
        pending.resendUntil = 0
        if (result?.authenticated) {
          await refresh()
          if (mounted.current) navigate('/app', { replace: true })
        } else {
          navigate('/login', {
            replace: true,
            state: {
              verifiedStep: true,
              notice: 'Email verified. Sign in to open your KRONOS workspace.',
            },
          })
        }
      } else if (reset) {
        await request(
          'resetPassword',
          resetToken
            ? { token: resetToken, password }
            : { email: address, code: recoveryCode.trim(), password },
        )
        if (!mounted.current) return
        pending.recoveryEmail = ''
        navigate('/login', {
          replace: true,
          state: {
            notice: 'Password updated. Sign in using your new password.',
          },
        })
      } else {
        await request('forgotPassword', { email: address })
        if (!mounted.current) return
        pending.recoveryEmail = address
        navigate('/reset-password', {
          state: {
            notice:
              'Recovery instructions have been submitted for email delivery.',
          },
        })
      }
    } catch (err: unknown) {
      if (mounted.current) setFailure(getError(err))
    } finally {
      requestLock.current = false
      if (mounted.current) setWorking(false)
    }
  }

  if (preview) {
    return (
      <div className="au-content">
        <h1>Explore KRONOS</h1>
        <p className="au-sub">
          This local preview uses fictional incidents. No account is required.
          Changes stay in this browser and do not affect any devices.
        </p>
        <button
          className="au-submit"
          type="button"
          onClick={() => {
            enterPreview()
            navigate('/app', { replace: true })
          }}
        >
          Open preview workspace
        </button>
      </div>
    )
  }

  return (
    <div className={'au-content' + (registration ? ' au-reg' : '')}>
      {registration && <RegistrationStepper step={1} />}
      {verify && fixedEmail && <RegistrationStepper step={2} />}
      {login && fromVerification && <RegistrationStepper step={3} />}
      <span className="au-emblem">
        <Glyph name={icon} size={25} />
      </span>
      <h1>{title}</h1>
      <p className="au-sub">
        {fixedEmail ? (
          <>
            Enter the six-digit code for <b>{maskEmail(email)}</b>.
          </>
        ) : (
          sub
        )}
      </p>
      {registration && (
        <div className="au-benefits" aria-label="Included workspace capabilities">
          <div>
            <Glyph name="check" size={16} />
            <span>Two-stage calibrated IoT threat monitoring</span>
          </div>
          <div>
            <Glyph name="check" size={16} />
            <span>TreeSHAP attributions &amp; six-agent triage</span>
          </div>
          <div>
            <Glyph name="check" size={16} />
            <span>Operator-approved containment &amp; PDF reports</span>
          </div>
        </div>
      )}
      <form
        className="au-form"
        noValidate
        onSubmit={submit}
        ref={formRef}
        aria-busy={working}
      >
        {registration && (
          <div className="au-field">
            <label htmlFor="au-fullname">Full name (optional)</label>
            <input
              id="au-fullname"
              type="text"
              autoComplete="name"
              maxLength={80}
              value={fullName}
              placeholder="Alex Rivera"
              onChange={(e) => setFullName(e.target.value)}
            />
          </div>
        )}
        {hasEmail && (
          <div className="au-field">
            <label htmlFor="au-email">Email address</label>
            <input
              id="au-email"
              type="email"
              inputMode="email"
              autoCapitalize="none"
              spellCheck={false}
              autoComplete="email"
              required
              value={email}
              placeholder="analyst@organization.com"
              onChange={(e) => setEmail(e.target.value)}
              aria-describedby={errors.email ? 'au-email-error' : undefined}
              aria-invalid={Boolean(errors.email)}
            />
            {errors.email && (
              <span id="au-email-error" className="au-field-error">
                {errors.email}
              </span>
            )}
          </div>
        )}
        {verify && (
          <OtpField value={code} onChange={setCode} error={errors.code} />
        )}
        {reset && !resetToken && (
          <div className="au-field">
            <label htmlFor="au-recovery">Recovery code</label>
            <input
              id="au-recovery"
              autoComplete="one-time-code"
              value={recoveryCode}
              onChange={(e) => setRecoveryCode(e.target.value)}
              required
              aria-invalid={Boolean(errors.code)}
              aria-describedby={errors.code ? 'au-recovery-error' : undefined}
            />
            {errors.code && (
              <span className="au-field-error" id="au-recovery-error">
                {errors.code}
              </span>
            )}
          </div>
        )}
        {hasPassword && (
          <PasswordField
            label={reset ? 'New password' : 'Password'}
            id="au-password"
            value={password}
            onChange={setPassword}
            error={errors.password}
            existing={login}
            guidance={reset}
            showStrength={registration}
          />
        )}
        {(registration || reset) && (
          <PasswordField
            label="Confirm password"
            id="au-confirm"
            value={confirm}
            onChange={setConfirm}
            error={errors.confirm}
          />
        )}
        {login && (
          <div className="au-form-links">
            {supportsRemember && (
              <label className="au-check">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                />
                Remember session
              </label>
            )}
            <Link to="/forgot-password">Forgot password?</Link>
          </div>
        )}
        {failure && (
          <p className="au-alert error" role="alert">
            {failure}
          </p>
        )}
        {notice && (
          <p className="au-alert" role="status">
            {notice}
          </p>
        )}
        <button className="au-submit" type="submit" disabled={working}>
          {working ? 'Please wait…' : action}
        </button>
        {verify && (
          <div className="au-resend">
            <button
              type="button"
              onClick={(e) => void submit(e, true)}
              disabled={working || seconds > 0}
            >
              {seconds > 0 ? `Resend in ${seconds}s` : 'Resend code'}
            </button>
            <Link
              to="/register"
              onClick={() => {
                pending.registrationEmail = ''
                pending.resendUntil = 0
              }}
            >
              Change email
            </Link>
          </div>
        )}
      </form>
      {registration ? (
        <div className="au-reg-foot">
          <span>
            Already have a KRONOS account? <Link to="/login">Sign In</Link>
          </span>
          <Link to="/">Back to website</Link>
        </div>
      ) : (
        <p className="au-switch">
          {login ? (
            <>
              New to KRONOS? <Link to="/register">Create an account</Link>
            </>
          ) : (
            <>
              Already have an account? <Link to="/login">Sign in</Link>
            </>
          )}
        </p>
      )}
    </div>
  )
}

export default function Auth() {
  const { pathname } = useLocation()
  const page = pathname.replace(/^\//, '') as Screen
  const screen = Object.hasOwn(screens, page) ? page : 'login'
  useEffect(() => {
    document.title = screens[screen].action + ' · KRONOS'
  }, [screen])
  return (
    <main className="au-shell">
      <aside className="au-art">
        <img className="au-art-image" src="/art/prism.webp" alt="" />
        <div className="au-shade" />
        <Link className="au-brand" to="/" aria-label="KRONOS homepage">
          <img src="/mark.svg" alt="" />
          <span>KRONOS</span>
        </Link>
        <div className="au-art-copy">
          <div className="au-product">
            <span />
            KRONOS
          </div>
          <h2>
            Intelligence
            <br />
            <em>beyond threats.</em>
          </h2>
          <p>
            An explainable security workspace for connected IoT environments.
          </p>
          <div className="au-spectrum" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
            <i />
          </div>
        </div>
      </aside>
      <section className="au-side" aria-label="Workspace access">
        <header className="au-head">
          <Link to="/" className="au-home">
            <Glyph name="back" size={16} />
            Homepage
          </Link>
          <Link to="/documentation">Documentation</Link>
        </header>
        <AuthenticationForm key={screen} screen={screen} />
      </section>
    </main>
  )
}
