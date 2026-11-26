import { EmptyChart, LegendItem } from './shared'

export interface ShapValue {
  label: string
  value: number
}
export interface ShapBarsProps {
  values: readonly ShapValue[]
  unit?: string
}

export function ShapBars({ values, unit }: ShapBarsProps) {
  const valid = values
    .filter((item) => Number.isFinite(item.value))
    .slice()
    .sort((a, b) => Math.abs(b.value) - Math.abs(a.value))
  if (!valid.length)
    return <EmptyChart>Feature contributions are unavailable.</EmptyChart>
  const max = Math.max(...valid.map((item) => Math.abs(item.value))) || 1
  const number = new Intl.NumberFormat('en', {
    signDisplay: 'exceptZero',
    maximumSignificantDigits: 3,
  })
  return (
    <div className="pv-chart pv-shap">
      <div className="pv-chart-key">
        <LegendItem color="#59bba9" label="Lowers output" />
        <LegendItem color="#9873eb" label="Raises output" />
      </div>
      <ul>
        {valid.map((item, index) => {
          const length = (Math.abs(item.value) * 99) / max
          return (
            <li key={index}>
              <span>{item.label}</span>
              <svg
                viewBox="0 0 200 24"
                preserveAspectRatio="none"
                role="img"
                aria-label={
                  item.label + ' contribution ' + number.format(item.value)
                }
              >
                <path
                  className="pv-shap-guides"
                  d="M1 3v18 M50 3v18 M150 3v18 M199 3v18"
                />
                <line
                  className="pv-baseline"
                  x1="100"
                  x2="100"
                  y1="0"
                  y2="24"
                />
                <rect
                  x={item.value < 0 ? 100 - length : 100}
                  y="5"
                  width={length}
                  height="14"
                  rx={Math.min(5, length / 2)}
                  fill={item.value < 0 ? '#59bba9' : '#9873eb'}
                />
              </svg>
              <strong>{number.format(item.value)}</strong>
            </li>
          )
        })}
      </ul>
      <p className="pv-chart-note">
        {unit
          ? 'Contribution in ' + unit + '.'
          : 'Feature contributions are relative to the model baseline.'}{' '}
        Zero is at the centre.
      </p>
    </div>
  )
}
