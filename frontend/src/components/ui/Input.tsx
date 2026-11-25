import React from 'react'
import { cn } from '@/utils/cn'

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string
  error?: string
  leftIcon?: React.ReactNode
  rightIcon?: React.ReactNode
  tabular?: boolean
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, label, error, leftIcon, rightIcon, tabular = false, id, ...props }, ref) => {
    const inputId = id || (label ? `input-${label.toLowerCase().replace(/\s+/g, '-')}` : undefined)

    return (
      <div className="w-full flex flex-col gap-1.5">
        {label && (
          <label htmlFor={inputId} className="text-xs font-mono text-text-secondary uppercase tracking-wider">
            {label}
          </label>
        )}
        <div className="relative flex items-center">
          {leftIcon && <div className="absolute left-3 text-text-muted pointer-events-none flex items-center">{leftIcon}</div>}
          <input
            id={inputId}
            ref={ref}
            className={cn(
              'w-full bg-canvas-secondary border border-border-subtle rounded-md px-3 py-2 text-sm text-text-primary placeholder:text-text-muted/60 transition-colors duration-150',
              'focus:outline-none focus:border-cyan-electric/70 focus:ring-1 focus:ring-cyan-electric/40',
              leftIcon && 'pl-9',
              rightIcon && 'pr-9',
              tabular && 'font-mono tabular-nums',
              error && 'border-crimson-threat/50 focus:border-crimson-threat focus:ring-crimson-threat/30',
              className
            )}
            {...props}
          />
          {rightIcon && <div className="absolute right-3 text-text-muted flex items-center">{rightIcon}</div>}
        </div>
        {error && <span className="text-xs text-crimson-threat font-mono mt-0.5">{error}</span>}
      </div>
    )
  }
)

Input.displayName = 'Input'
