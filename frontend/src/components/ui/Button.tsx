import React from 'react'
import { cn } from '@/utils/cn'

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost' | 'outline' | 'intelligence'
  size?: 'sm' | 'md' | 'lg'
  isLoading?: boolean
  icon?: React.ReactNode
  leftIcon?: React.ReactNode
  rightIcon?: React.ReactNode
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = 'primary',
      size = 'md',
      isLoading = false,
      disabled,
      icon,
      leftIcon,
      rightIcon,
      children,
      ...props
    },
    ref
  ) => {
    const actualLeftIcon = leftIcon || icon
    const baseStyles =
      'inline-flex items-center justify-center font-medium transition-all duration-150 select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-intelligence/60 active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none disabled:active:scale-100 rounded-lg'

    const sizeStyles = {
      sm: 'text-xs px-3 py-1.5 gap-1.5',
      md: 'text-sm px-4 py-2 gap-2',
      lg: 'text-base px-5 py-2.5 gap-2.5',
    }

    const variantStyles = {
      primary:
        'kronos-btn-primary font-semibold hover:brightness-110 shadow-obsidian-glow border border-transparent',
      secondary:
        'bg-canvas-secondary hover:bg-canvas-elevated text-text-primary border border-border-subtle hover:border-border-strong',
      danger:
        'bg-crimson-threat/10 text-crimson-threat border border-crimson-threat/30 hover:bg-crimson-threat/20 shadow-threat-glow',
      intelligence:
        'bg-violet-intelligence/12 text-violet-intelligence border border-violet-intelligence/35 hover:bg-violet-intelligence/20 shadow-violet-glow',
      ghost:
        'text-text-secondary hover:text-text-primary hover:bg-canvas-elevated',
      outline:
        'border border-border-strong bg-canvas-primary/80 text-text-primary hover:border-violet-intelligence/60 hover:bg-canvas-secondary',
    }

    return (
      <button
        ref={ref}
        disabled={disabled || isLoading}
        className={cn(baseStyles, sizeStyles[size], variantStyles[variant], className)}
        {...props}
      >
        {isLoading ? (
          <svg className="animate-spin h-4 w-4 text-current" viewBox="0 0 24 24" fill="none">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
          </svg>
        ) : (
          actualLeftIcon
        )}
        <span>{children}</span>
        {!isLoading && rightIcon}
      </button>
    )
  }
)

Button.displayName = 'Button'
