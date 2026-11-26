import { useState } from 'react'
import { chartNumber, count, EmptyChart } from './shared'

export interface SeverityValue {
  label: string
  value: number
  color?: string
}
export interface SeverityDonutProps {
  data: readonly SeverityValue[]
}
const colors: Record<string, string> = {
  critical: '#e66d78',
  high: '#ed996a',
  medium: '#efc35c',
  low: '#5baed6',
  informational: '#9270ee',
  safe: '#46a995',
  healthy: '#46a995',
}
const fallbacks = [
  '#9471ed',
  '#67bbaa',
  '#efa373',
  '#9ecc5c',
  '#6ba7d3',
  '#d78ab9',
]

export function SeverityDonut({ data }: SeverityDonutProps) {
  const [selected, setSelected] = useState<number | null>(null)
  const total = data.reduce((sum, item) => sum + chartNumber(item.value), 0)
  const slices = data.map((v, index) => ({
    ...v,
    value: chartNumber(v.value),
    color:
      v.color ??
      colors[v.label.toLowerCase()] ??
      fallbacks[index % fallbacks.length],
  }))
  const active = selected === null ? undefined : slices[selected]
  const segments = slices.filter((s) => s.value > 0).length
  let offset = 0
  if (!data.length)
    return <EmptyChart>No severity distribution available.</EmptyChart>
  return (
    <div className="pv-chart pv-distribution">
      <div className="pv-donut">
        <svg
          viewBox="0 0 180 180"
          aria-label={'Incident severity, total ' + count(total)}
          role="img"
        >
          <circle
            className="pv-track"
            cx="90"
            cy="90"
            r="70"
            fill="none"
            strokeWidth="19"
          />
          {slices.map((slice, index) => {
            if (!total || !slice.value) return null
            const portion = (100 * slice.value) / total
            const gap = segments > 1 ? Math.min(1.6, portion / 6) : 0
            const start = offset
            offset += portion
            return (
              <circle
                key={index}
                cx="90"
                cy="90"
                r="70"
                pathLength="100"
                fill="none"
                strokeWidth={selected === index ? 22 : 19}
                opacity={active && selected !== index ? 0.4 : 1}
                stroke={slice.color}
                strokeDasharray={portion - gap + ' ' + (100 - portion + gap)}
                strokeDashoffset={-start - gap / 2}
                transform="rotate(-90 90 90)"
                onMouseEnter={() => setSelected(index)}
                onMouseLeave={() => setSelected(null)}
              >
                <title>
                  {slice.label} · {count(slice.value)}
                </title>
              </circle>
            )
          })}
        </svg>
        <div className="pv-donut-center">
          <b>{count(active?.value ?? total)}</b>
          <span>{active?.label ?? 'Incidents'}</span>
        </div>
      </div>
      <ul className="pv-distribution-key">
        {slices.map((slice, index) => (
          <li key={index}>
            <button
              type="button"
              aria-pressed={selected === index}
              onFocus={() => setSelected(index)}
              onBlur={() => setSelected(null)}
              onMouseEnter={() => setSelected(index)}
              onMouseLeave={() => setSelected(null)}
              onClick={() => setSelected(index)}
            >
              <span
                className="pv-color"
                style={{ background: slice.color }}
                aria-hidden="true"
              />
              <span>{slice.label}</span>
              <strong>{count(slice.value)}</strong>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
