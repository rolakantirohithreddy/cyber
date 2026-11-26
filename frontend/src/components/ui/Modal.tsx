import React, { useEffect, useId, useRef } from 'react'
import { X } from 'lucide-react'
import { cn } from '@/utils/cn'

interface ModalProps {
  isOpen: boolean
  onClose: () => void
  title: string
  description?: string
  children: React.ReactNode
  size?: 'sm' | 'md' | 'lg' | 'xl'
  lightDismiss?: boolean
}

export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  description,
  children,
  size = 'md',
  lightDismiss = true,
}) => {
  const dialogRef = useRef<HTMLDialogElement | null>(null)
  const pressedOutsideRef = useRef(false)
  const titleId = useId()

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    if (isOpen) {
      if (!dialog.open) {
        if (typeof dialog.showModal === 'function') {
          dialog.showModal()
        } else {
          dialog.setAttribute('open', 'true')
        }
      }
    } else if (dialog.open) {
      if (typeof dialog.close === 'function') {
        dialog.close()
      } else {
        dialog.removeAttribute('open')
      }
    }
  }, [isOpen])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    const handleCancel = (e: Event) => {
      e.preventDefault()
      onClose()
    }
    const handleClose = () => {
      dialog.returnValue = ''
      if (isOpen) onClose()
    }

    dialog.addEventListener('cancel', handleCancel)
    dialog.addEventListener('close', handleClose)
    return () => {
      dialog.removeEventListener('cancel', handleCancel)
      dialog.removeEventListener('close', handleClose)
    }
  }, [isOpen, onClose])

  if (!isOpen) return null

  const sizeClasses = {
    sm: 'max-w-md',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl',
  }

  const isOutside = (e: React.PointerEvent<HTMLDialogElement>, dialog: HTMLDialogElement) => {
    const rect = dialog.getBoundingClientRect()
    return (
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom
    )
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      {...(lightDismiss ? { closedby: 'any' } : {})}
      onPointerDown={(e) => {
        if (lightDismiss && dialogRef.current) {
          pressedOutsideRef.current = isOutside(e, dialogRef.current)
        }
      }}
      onPointerUp={(e) => {
        if (lightDismiss && pressedOutsideRef.current && dialogRef.current && isOutside(e, dialogRef.current)) {
          onClose()
        }
        pressedOutsideRef.current = false
      }}
      className={cn(
        'w-[calc(100%-2rem)] rounded-[24px] bg-canvas-primary border border-border-strong shadow-prism-float p-0 text-text-primary backdrop:bg-black/50',
        sizeClasses[size]
      )}
    >
      <div className="flex items-start justify-between px-6 py-5 border-b border-border-subtle gap-4">
        <div>
          <h1 id={titleId} className="font-display text-lg font-bold text-text-primary">
            {title}
          </h1>
          {description && <p className="text-xs text-text-secondary mt-1">{description}</p>}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-2 rounded-xl text-text-muted hover:text-text-primary hover:bg-canvas-secondary transition-colors shrink-0"
          aria-label="Close modal"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-6 max-h-[80vh] overflow-y-auto">{children}</div>
    </dialog>
  )
}
