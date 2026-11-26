import React from 'react'
import { cn } from '@/utils/cn'

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'mint'
  size?: 'sm' | 'md' | 'lg'
  isLoading?: boolean
  icon?: React.ReactNode
  leftIcon?: React.ReactNode
  rightIcon?: React.ReactNode
}

export const Button: React.FC<ButtonProps> = ({
  children,
  variant = 'primary',
  size = 'md',
  isLoading = false,
  icon,
  leftIcon,
  rightIcon,
  className,
  disabled,
  type = 'button',
  ...props
}) => {
  const leadingIcon = leftIcon ?? icon

  const variants = {
    primary:
      'kronos-btn-primary text-white shadow-prism-violet hover:brightness-110 active:brightness-95 border border-transparent',
    secondary:
      'bg-canvas-secondary text-text-primary hover:bg-canvas-elevated border border-border-subtle shadow-sm',
    outline:
      'bg-canvas-primary text-text-primary hover:bg-canvas-secondary border border-border-strong',
    ghost:
      'bg-transparent text-text-secondary hover:text-text-primary hover:bg-canvas-secondary border border-transparent',
    danger:
      'bg-crimson-threat/12 text-crimson-threat hover:bg-crimson-threat/20 border border-crimson-threat/35',
    mint:
      'bg-gradient-to-r from-[#16796A] to-[#50B5A4] text-white hover:brightness-110 border border-transparent shadow-sm',
  }

  const sizes = {
    sm: 'px-3.5 py-2 text-xs rounded-xl gap-1.5 min-h-[34px]',
    md: 'px-4 py-2.5 text-sm rounded-xl gap-2 min-h-[42px]',
    lg: 'px-6 py-3 text-sm sm:text-base rounded-2xl gap-2.5 min-h-[48px]',
  }

  return (
    <button
      type={type}
      disabled={disabled || isLoading}
      className={cn(
        'inline-flex items-center justify-center font-semibold tracking-tight transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap',
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    >
      {isLoading ? (
        <span className="inline-block w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin shrink-0" />
      ) : (
        leadingIcon && <span className="shrink-0">{leadingIcon}</span>
      )}
      {children}
      {!isLoading && rightIcon && <span className="shrink-0">{rightIcon}</span>}
    </button>
  )
}
