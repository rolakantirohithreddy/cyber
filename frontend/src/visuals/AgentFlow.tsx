import { useState } from 'react'
import {
  activate,
  EmptyChart,
  shortLabel,
  useChartId,
  useChartWidth,
} from './shared'

export interface AgentNode {
  id: string
  label: string
  status?: string
  dependsOn?: readonly string[]
}
export interface AgentFlowProps {
  agents: readonly AgentNode[]
  selectedId?: string
  onSelect?: (id: string) => void
}
const tones = ['#9472e8', '#56a392', '#ba8054', '#528eb2', '#a270a3', '#739b4d']
const marks = [
  'M-7 3l4-6 3 3 6-7M2-7h4v4',
  'M0-8 7-5v6c0 3-3 5-7 7-4-2-7-4-7-7v-6Z',
  'M-5-7h7l4 4v10H-5ZM2-7v5h4M-2 1h5M-2 4h3',
  'M-6 6v-6h12v6M0 0v-6M-3-3l3-3 3 3',
  'M-7 0l4 4 9-10',
  'M-6 7V-7h12V7ZM-3-3h6M-3 0h6M-3 3h4',
]

export function AgentFlow({ agents, selectedId, onSelect }: AgentFlowProps) {
  const { ref, width } = useChartWidth()
  const [local, setLocal] = useState<string>()
  const id = useChartId()
  const selected = selectedId ?? local
  const cols = width < 480 ? 2 : 3
  const gap = width < 480 ? 15 : 30
  const margin = 7
  const cardWidth = (width - margin * 2 - gap * (cols - 1)) / cols
  const cardHeight = 86,
    rowGap = 35,
    rows = Math.ceil(agents.length / cols)
  const h = rows * cardHeight + Math.max(0, rows - 1) * rowGap + 14
  const positions = agents.map((_, i) => {
    const row = Math.floor(i / cols),
      col = row % 2 ? cols - 1 - (i % cols) : i % cols
    return {
      x: margin + col * (cardWidth + gap),
      y: margin + row * (cardHeight + rowGap),
      row,
      col,
    }
  })
  const indices = new Map(agents.map((agent, i) => [agent.id, i]))
  function choose(agentId: string) {
    setLocal(agentId)
    onSelect?.(agentId)
  }
  if (!agents.length)
    return <EmptyChart>No agent workflow available.</EmptyChart>
  return (
    <div ref={ref} className="pv-chart pv-agents">
      <svg
        className="pv-svg"
        viewBox={'0 0 ' + width + ' ' + h}
        role="group"
        aria-label="Agent dependency diagram. Select an agent to inspect its role."
      >
        <defs>
          <marker
            id={id + '-arrow'}
            viewBox="0 0 8 8"
            refX="7"
            refY="4"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path
              d="m1 1 5 3-5 3"
              fill="none"
              stroke="#9e8ebb"
              strokeWidth="1.3"
            />
          </marker>
        </defs>
        {agents.flatMap((agent, i) =>
          (agent.dependsOn ?? []).map((dep) => {
            const source = indices.get(dep)
            if (source === undefined || source === i) return null
            const a = positions[source],
              b = positions[i]
            const sameRow = a.row === b.row
            const dir = sameRow
              ? Math.sign(b.col - a.col)
              : Math.sign(b.row - a.row)
            const ax =
              a.x + (sameRow ? (dir > 0 ? cardWidth : 0) : cardWidth / 2)
            const bx =
              b.x + (sameRow ? (dir > 0 ? -3 : cardWidth + 3) : cardWidth / 2)
            const ay =
              a.y + (sameRow ? cardHeight / 2 : dir > 0 ? cardHeight : 0)
            const by =
              b.y + (sameRow ? cardHeight / 2 : dir > 0 ? -3 : cardHeight + 3)
            const middle = (ay + by) / 2
            const path = sameRow
              ? 'M' + ax + ' ' + ay + ' L' + bx + ' ' + by
              : 'M' +
                ax +
                ' ' +
                ay +
                ' C' +
                ax +
                ' ' +
                middle +
                ',' +
                bx +
                ' ' +
                middle +
                ',' +
                bx +
                ' ' +
                by
            return (
              <path
                className={
                  'pv-link' +
                  (selected === agent.id || selected === dep
                    ? ' pv-link-hot'
                    : '')
                }
                key={agent.id + dep}
                d={path}
                markerEnd={'url(#' + id + '-arrow)'}
              />
            )
          }),
        )}
        {agents.map((agent, i) => {
          const { x, y } = positions[i],
            tone = tones[i % tones.length]
          const words = agent.label.split(' '),
            maxChars = Math.max(7, Math.floor((cardWidth - 23) / 7.7))
          let line1 = '',
            line2 = ''
          for (const word of words) {
            if (!line2 && (!line1 || (line1 + ' ' + word).length <= maxChars))
              line1 = [line1, word].filter(Boolean).join(' ')
            else line2 = [line2, word].filter(Boolean).join(' ')
          }
          return (
            <g
              className={
                'pv-agent' + (selected === agent.id ? ' pv-agent-active' : '')
              }
              role="button"
              tabIndex={0}
              aria-label={
                agent.label + (agent.status ? ', ' + agent.status : '')
              }
              aria-pressed={agent.id === selected}
              key={agent.id}
              transform={'translate(' + x + ',' + y + ')'}
              onKeyDown={(e) => activate(e, () => choose(agent.id))}
              onClick={() => choose(agent.id)}
            >
              <title>
                {agent.label +
                  (agent.dependsOn?.length
                    ? ' · Depends on ' +
                      agent.dependsOn
                        .map(
                          (dep) => agents[indices.get(dep) ?? -1]?.label ?? dep,
                        )
                        .join(', ')
                    : '') +
                  (agent.status ? ' · ' + agent.status : '')}
              </title>
              <rect
                className="pv-agent-card"
                width={cardWidth}
                height={cardHeight}
                rx="14"
              />
              <rect
                x="11"
                y="10"
                width="25"
                height="25"
                rx="8"
                fill={tone}
                opacity=".16"
              />
              <path
                d={marks[i % marks.length]}
                fill="none"
                stroke={tone}
                strokeWidth="1.65"
                strokeLinecap="round"
                strokeLinejoin="round"
                transform="translate(23.5,22.5) scale(.85)"
              />
              {agent.status && (
                <text
                  x={cardWidth - 10}
                  y="26"
                  textAnchor="end"
                  className="pv-agent-status"
                >
                  {shortLabel(
                    agent.status,
                    Math.max(4, Math.floor((cardWidth - 56) / 6)),
                  )}
                </text>
              )}
              <text x="12" y={line2 ? 54 : 61} className="pv-agent-label">
                {shortLabel(line1, maxChars)}
                {line2 && (
                  <tspan x="12" dy="17">
                    {shortLabel(line2, maxChars)}
                  </tspan>
                )}
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}
