import { useState } from 'react'
import type { KeyboardEvent } from 'react'
import {
  chartNumber,
  compact,
  count,
  EmptyChart,
  LegendItem,
  shortLabel,
  useChartId,
  useChartWidth,
} from './shared'

export interface ActivityPoint {
  label: string
  benign: number
  threat: number
}
export interface ActivityBarsProps {
  data: readonly ActivityPoint[]
  unit?: string
}

function stepFor(value: number) {
  if (!value) return 1
  const rough = value / 4
  const power = 10 ** Math.floor(Math.log10(rough))
  const multiples = [1, 2, 2.5, 5, 10]
  return (
    power * (multiples.find((candidate) => candidate >= rough / power) ?? 10)
  )
}

export function ActivityBars({
  data,
  unit = 'observations',
}: ActivityBarsProps) {
  const { ref, width } = useChartWidth()
  const id = useChartId()
  const [hovered, setHovered] = useState<number | null>(null)
  const [focused, setFocused] = useState<number | null>(null)
  const [cursor, setCursor] = useState(0)
  const active = hovered ?? focused
  const point = active !== null ? data[active] : undefined
  const left = width < 420 ? 35 : 44
  const top = 12
  const height = 156
  const space = Math.max(1, width - left - 3) / Math.max(data.length, 1)
  const bar = Math.min(width < 430 ? 20 : 28, space * 0.67)
  const step = stepFor(
    Math.max(
      0,
      ...data.map(
        (item) => chartNumber(item.benign) + chartNumber(item.threat),
      ),
    ),
  )
  const max = step * 4
  const y = (value: number) => (height * value) / max
  const labelEvery = Math.max(
    1,
    Math.ceil(data.length / Math.max(2, Math.floor((width - left) / 74))),
  )

  function move(event: KeyboardEvent<SVGGElement>, index: number) {
    const next = {
      ArrowRight: Math.min(index + 1, data.length - 1),
      ArrowLeft: Math.max(index - 1, 0),
      Home: 0,
      End: data.length - 1,
    }[event.key]
    if (next === undefined) return
    event.preventDefault()
    setCursor(next)
    ref.current
      ?.querySelector<SVGGElement>('[data-bin="' + next + '"]')
      ?.focus()
  }

  if (!data.length)
    return <EmptyChart>No traffic observations in this range.</EmptyChart>
  return (
    <div className="pv-chart pv-activity" ref={ref}>
      <div className="pv-chart-key">
        <LegendItem color="#8860ec" label="Benign" />
        <LegendItem color="#ed9a71" label="Detected threats" />
      </div>
      <svg
        className="pv-svg"
        viewBox={'0 0 ' + width + ' 202'}
        role="group"
        aria-label={
          'Network activity in ' +
          unit +
          '. Use left and right arrow keys to explore.'
        }
      >
        <defs>
          <linearGradient id={id + '-benign'} x1="0" x2="0" y1="0" y2="1">
            <stop stopColor="#a988f5" />
            <stop offset="1" stopColor="#7652df" />
          </linearGradient>
          <linearGradient id={id + '-threat'} x1="0" x2="0" y1="0" y2="1">
            <stop stopColor="#ffbb90" />
            <stop offset="1" stopColor="#e28c65" />
          </linearGradient>
        </defs>
        {[0, 1, 2, 3, 4].map((tick) => {
          const pos = top + height - (tick * height) / 4
          return (
            <g key={tick} aria-hidden="true">
              <line
                className="pv-gridline"
                x1={left}
                x2={width - 1}
                y1={pos}
                y2={pos}
              />
              <text
                className="pv-tick"
                x={left - 8}
                y={pos + 4}
                textAnchor="end"
              >
                {compact(step * tick)}
              </text>
            </g>
          )
        })}
        {data.map((item, index) => {
          const x = left + (index + 0.5) * space
          const benign = chartNumber(item.benign),
            threat = chartNumber(item.threat)
          const h = y(benign + threat),
            bottom = top + height
          const cap = Math.min(bar / 2, h / 2, 7)
          const showLabel = index % labelEvery === 0
          return (
            <g
              key={index}
              data-bin={index}
              className="pv-chart-point"
              role="button"
              aria-label={
                item.label +
                ', ' +
                count(benign) +
                ' benign, ' +
                count(threat) +
                ' threats'
              }
              tabIndex={index === Math.min(cursor, data.length - 1) ? 0 : -1}
              onFocus={() => {
                setFocused(index)
                setCursor(index)
              }}
              onBlur={() => setFocused(null)}
              onMouseEnter={() => setHovered(index)}
              onMouseLeave={() => setHovered(null)}
              onClick={() =>
                setFocused((current) => (current === index ? null : index))
              }
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  setFocused((current) => (current === index ? null : index))
                } else move(event, index)
              }}
            >
              <rect
                className={
                  'pv-hit ' + (active === index ? 'pv-hit-active' : '')
                }
                x={x - space / 2}
                y={top}
                width={Math.max(space, 1)}
                height={height + 4}
                rx="5"
              />
              <defs>
                <clipPath id={id + '-bar-' + index}>
                  <rect
                    x={x - bar / 2}
                    y={bottom - h}
                    width={bar}
                    height={h}
                    rx={cap}
                  />
                </clipPath>
              </defs>
              <g clipPath={'url(#' + id + '-bar-' + index + ')'}>
                <rect
                  x={x - bar / 2}
                  y={bottom - y(benign)}
                  width={bar}
                  height={y(benign)}
                  fill={'url(#' + id + '-benign)'}
                />
                <rect
                  x={x - bar / 2}
                  y={bottom - h}
                  width={bar}
                  height={y(threat)}
                  fill={'url(#' + id + '-threat)'}
                />
              </g>
              {showLabel && (
                <text className="pv-tick" x={x} y={191} textAnchor="middle">
                  {shortLabel(item.label, width < 420 ? 6 : 9)}
                </text>
              )}
            </g>
          )
        })}
      </svg>
      {point && (
        <div className="pv-float-tip" role="status">
          <strong>{point.label}</strong>
          <span>
            {count(chartNumber(point.benign))} benign ·{' '}
            {count(chartNumber(point.threat))} threats
          </span>
        </div>
      )}
    </div>
  )
}
