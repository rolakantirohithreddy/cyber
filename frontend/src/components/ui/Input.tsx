import React, { useId } from 'react'
import { AlertCircle } from 'lucide-react'
import { cn } from '@/utils/cn'

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string
  hint?: string
  error?: string
  leftIcon?: React.ReactNode
  rightIcon?: React.ReactNode
  tabular?: boolean
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ label, hint, error, leftIcon, rightIcon, className, tabular = false, id, ...props }, ref) => {
    const fallbackId = useId()
    const inputId = id || fallbackId
    const hintId = `${inputId}-hint`
    const errorId = `${inputId}-error`

    const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ') || undefined

    return (
      <div className="space-y-1.5 w-full">
        {label && (
          <label
            htmlFor={inputId}
            className="text-xs font-semibold text-text-secondary flex items-center justify-between gap-2"
          >
            <span>{label}</span>
          </label>
        )}

        {hint && (
          <p id={hintId} className="text-xs text-text-muted">
            {hint}
          </p>
        )}

        <div className="relative group">
          {leftIcon && (
            <div
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted group-focus-within:text-violet-intelligence transition-colors pointer-events-none"
              aria-hidden="true"
            >
              {leftIcon}
            </div>
          )}

          <input
            ref={ref}
            id={inputId}
            aria-invalid={error ? 'true' : undefined}
            aria-describedby={describedBy}
            className={cn(
              'w-full rounded-xl bg-canvas-secondary border border-border-subtle px-3.5 py-2.5 text-sm text-text-primary placeholder:text-text-muted/80 min-h-[44px] transition-all',
              'focus:outline-none focus:bg-canvas-primary focus:border-violet-intelligence focus:ring-2 focus:ring-violet-intelligence/18',
              leftIcon && 'pl-10',
              rightIcon && 'pr-10',
              error && 'border-crimson-threat focus:border-crimson-threat focus:ring-crimson-threat/20',
              tabular && 'tabular-nums font-mono tracking-wider',
              className
            )}
            {...props}
          />

          {rightIcon && (
            <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center">
              {rightIcon}
            </div>
          )}
        </div>

        {error && (
          <p id={errorId} className="text-xs text-crimson-threat flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </p>
        )}
      </div>
    )
  }
)
Input.displayName = 'Input'
