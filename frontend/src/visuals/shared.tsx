import { useId, useLayoutEffect, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'

export function useChartId() {
  return 'prism-' + useId().replace(/[^A-Za-z0-9_-]/g, '')
}

/** Measure only the chart container. Heights never feed back into width. */
export function useChartWidth(fallback = 640) {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(fallback)
  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const measure = () => {
      const next = Math.floor(element.clientWidth)
      if (next > 0) setWidth(next)
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return { ref, width }
}

export function activate(
  event: KeyboardEvent<SVGGElement>,
  callback: () => void,
) {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    callback()
  }
}

export function count(value: number) {
  return new Intl.NumberFormat('en', { maximumFractionDigits: 2 }).format(value)
}

export function compact(value: number) {
  return new Intl.NumberFormat('en', {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value)
}

export function chartNumber(value: number) {
  return Number.isFinite(value) && value > 0 ? value : 0
}

export function shortLabel(label: string, length: number) {
  return label.length > length ? label.slice(0, length - 1) + '…' : label
}

export function EmptyChart({ children }: { children: string }) {
  return <div className="pv-empty">{children}</div>
}

export function LegendItem({ color, label }: { color: string; label: string }) {
  return (
    <span className="pv-legend-item">
      <i style={{ backgroundColor: color }} aria-hidden="true" />
      {label}
    </span>
  )
}
