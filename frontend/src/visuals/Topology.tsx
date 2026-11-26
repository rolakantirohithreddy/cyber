import { useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import {
  activate,
  EmptyChart,
  shortLabel,
  useChartId,
  useChartWidth,
} from './shared'

export interface TopologyNode {
  id: string
  label: string
  kind?: string
  status?: string
  x?: number
  y?: number
}
export interface TopologyEdge {
  source: string
  target: string
}
export interface TopologyProps {
  nodes: readonly TopologyNode[]
  edges: readonly TopologyEdge[]
  selectedId?: string
  onSelect?: (id: string) => void
}
type Position = { x: number; y: number }
const tints = ['#8e6dee', '#47a998', '#dc985f', '#5b9dcb', '#ba76a4', '#8eae5a']

function DeviceGlyph({ kind }: { kind: string }) {
  const type = kind.toLowerCase()
  let shape
  if (/gateway|router|switch|hub/.test(type))
    shape = (
      <>
        <rect x="-9" y="0" width="18" height="6" rx="2" />
        <path d="M-6 0v-7m12 7v-7m-9 10h.2M0 3h.2" />
      </>
    )
  else if (/camera/.test(type))
    shape = (
      <>
        <rect x="-8" y="-6" width="12" height="12" rx="3" />
        <path d="m4-3 5-3v12L4 3" />
      </>
    )
  else if (/temp|therm/.test(type))
    shape = (
      <>
        <path d="M-2.5 1.5v-8a2.5 2.5 0 1 1 5 0v8a5 5 0 1 1-5 0Z" />
        <path d="M0-3v8" />
      </>
    )
  else if (/lock|door/.test(type))
    shape = (
      <>
        <rect x="-7" y="-1" width="14" height="9" rx="2" />
        <path d="M-4-1v-3a4 4 0 0 1 8 0v3M0 3v2" />
      </>
    )
  else if (/light|lamp|bulb/.test(type))
    shape = (
      <>
        <path d="M-3 4c0-3-3-4-3-8a6 6 0 1 1 12 0c0 4-3 5-3 8Zm0 3h6" />
      </>
    )
  else if (/server|nas|recorder/.test(type))
    shape = (
      <>
        <rect x="-8" y="-8" width="16" height="6" rx="2" />
        <rect x="-8" y="1" width="16" height="6" rx="2" />
        <path d="M-5-5h1m-1 9h1" />
      </>
    )
  else if (/laptop|computer|console|workstation/.test(type))
    shape = (
      <>
        <rect x="-7" y="-7" width="14" height="11" rx="2" />
        <path d="m-7 4-3 3h20L7 4" />
      </>
    )
  else
    shape = (
      <>
        <rect x="-6" y="-6" width="12" height="12" rx="3" />
        <rect x="-2.25" y="-2.25" width="4.5" height="4.5" rx="1" />
        <path d="M-3-9v3m6-3v3m-6 12v3m6-3v3m-12-12h3m-3 6h3m12-6h3m-3 6h3" />
      </>
    )
  return (
    <g
      stroke="currentColor"
      fill="none"
      strokeWidth="1.55"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {shape}
    </g>
  )
}

/** Drag a blank area, or focus the map and use arrows to pan. Data coordinates are normalized. */
export function Topology({
  nodes,
  edges,
  selectedId,
  onSelect,
}: TopologyProps) {
  const { ref, width } = useChartWidth()
  const id = useChartId()
  const [local, setLocal] = useState<string>()
  const [scale, setScale] = useState(1)
  const [pan, setPan] = useState<Position>({ x: 0, y: 0 })
  const drag = useRef<{ start: Position; origin: Position } | null>(null)
  const selected = selectedId ?? local
  const small = width < 480
  const height = small ? 370 : 365
  const margin = small ? 43 : 72
  const spaceY = height - 108
  const mid = { x: width / 2, y: height / 2 - 12 }
  const degree = new Map<string, number>()
  const validIds = new Set(nodes.map((node) => node.id))
  const links = edges.filter(
    (edge) => validIds.has(edge.source) && validIds.has(edge.target),
  )
  links.forEach((edge) => {
    degree.set(edge.source, (degree.get(edge.source) ?? 0) + 1)
    degree.set(edge.target, (degree.get(edge.target) ?? 0) + 1)
  })
  const hub = nodes.reduce<TopologyNode | undefined>(
    (best, node) =>
      !best || (degree.get(node.id) ?? 0) > (degree.get(best.id) ?? 0)
        ? node
        : best,
    undefined,
  )
  const outer = nodes.filter((node) => node.id !== hub?.id)
  const positions = new Map<string, Position>()
  nodes.forEach((node) => {
    if (
      node.x !== undefined &&
      node.y !== undefined &&
      Number.isFinite(node.x) &&
      Number.isFinite(node.y)
    ) {
      positions.set(node.id, {
        x: margin + Math.max(0, Math.min(1, node.x)) * (width - 2 * margin),
        y: 40 + Math.max(0, Math.min(1, node.y)) * spaceY,
      })
    } else if (node.id === hub?.id) positions.set(node.id, mid)
    else {
      const angle =
        (outer.indexOf(node) * 2 * Math.PI) / Math.max(outer.length, 1) -
        Math.PI / 2
      positions.set(node.id, {
        x: mid.x + (width / 2 - margin) * Math.cos(angle),
        y: mid.y + spaceY * 0.5 * Math.sin(angle),
      })
    }
  })

  function choose(nodeId: string) {
    setLocal(nodeId)
    onSelect?.(nodeId)
  }
  function zoom(delta: number) {
    setScale((current) =>
      Math.min(3, Math.max(0.6, Math.round((current + delta) * 100) / 100)),
    )
  }
  function reset() {
    setScale(1)
    setPan({ x: 0, y: 0 })
  }
  function keyPan(event: KeyboardEvent<SVGSVGElement>) {
    if (event.currentTarget !== event.target) return
    const shifts: Record<string, Position> = {
      ArrowLeft: { x: 24, y: 0 },
      ArrowRight: { x: -24, y: 0 },
      ArrowUp: { x: 0, y: 24 },
      ArrowDown: { x: 0, y: -24 },
    }
    if (shifts[event.key]) {
      event.preventDefault()
      const shift = shifts[event.key]
      setPan((value) => ({ x: value.x + shift.x, y: value.y + shift.y }))
    }
  }
  function pointerDown(event: PointerEvent<SVGSVGElement>) {
    if (
      event.button !== 0 ||
      (event.target as Element).closest('[data-device]')
    )
      return
    drag.current = {
      start: { x: event.clientX, y: event.clientY },
      origin: pan,
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  function pointerMove(event: PointerEvent<SVGSVGElement>) {
    if (drag.current) {
      const { start, origin } = drag.current
      setPan({
        x: origin.x + event.clientX - start.x,
        y: origin.y + event.clientY - start.y,
      })
    }
  }
  if (!nodes.length)
    return <EmptyChart>No devices available for this topology.</EmptyChart>
  return (
    <div className="pv-chart pv-map" ref={ref}>
      <svg
        className="pv-map-svg"
        viewBox={'0 0 ' + width + ' ' + height}
        role="group"
        tabIndex={0}
        aria-label="Network topology. Drag or use arrow keys to pan. Select a device for details."
        onPointerDown={pointerDown}
        onPointerMove={pointerMove}
        onPointerUp={() => {
          drag.current = null
        }}
        onPointerCancel={() => {
          drag.current = null
        }}
        onLostPointerCapture={() => {
          drag.current = null
        }}
        onKeyDown={keyPan}
      >
        <defs>
          <pattern
            id={id + '-dots'}
            width="15"
            height="15"
            patternUnits="userSpaceOnUse"
          >
            <circle className="pv-map-dot" cx="2" cy="2" r="0.85" />
          </pattern>
        </defs>
        <rect width={width} height={height} fill={'url(#' + id + '-dots)'} />
        <g
          transform={
            'translate(' +
            (mid.x + pan.x) +
            ' ' +
            (mid.y + pan.y) +
            ') scale(' +
            scale +
            ') translate(' +
            -mid.x +
            ' ' +
            -mid.y +
            ')'
          }
        >
          {links.map((edge, index) => {
            const a = positions.get(edge.source)!,
              b = positions.get(edge.target)!
            const hot = edge.source === selected || edge.target === selected
            return (
              <path
                key={index}
                className={'pv-link' + (hot ? ' pv-link-hot' : '')}
                d={
                  'M' +
                  a.x +
                  ' ' +
                  a.y +
                  ' C' +
                  (a.x + (b.x - a.x) * 0.25) +
                  ' ' +
                  a.y +
                  ', ' +
                  (a.x + (b.x - a.x) * 0.75) +
                  ' ' +
                  b.y +
                  ', ' +
                  b.x +
                  ' ' +
                  b.y
                }
              />
            )
          })}
          {nodes.map((node, index) => {
            const pos = positions.get(node.id)!,
              type = node.kind ?? 'Device'
            const tint =
              node.id === hub?.id
                ? tints[0]
                : tints[1 + (index % (tints.length - 1))]
            const isSelected = selected === node.id
            const label = shortLabel(node.label, small ? 13 : 21)
            const status = node.status ?? ''
            return (
              <g
                key={node.id}
                data-device={node.id}
                className={'pv-node' + (isSelected ? ' pv-node-selected' : '')}
                role="button"
                tabIndex={0}
                aria-label={
                  node.label + ', ' + type + (status ? ', ' + status : '')
                }
                aria-pressed={isSelected}
                onKeyDown={(event) => activate(event, () => choose(node.id))}
                onClick={() => choose(node.id)}
                transform={'translate(' + pos.x + ' ' + pos.y + ')'}
              >
                <title>
                  {[node.label, type, status].filter(Boolean).join(' · ')}
                </title>
                <circle className="pv-node-halo" r="26" fill={tint} />
                <circle className="pv-node-disk" r="19" stroke={tint} />
                <g style={{ color: tint }}>
                  <DeviceGlyph kind={type} />
                </g>
                {status && (
                  <circle
                    cx="14"
                    cy="-14"
                    r="4.4"
                    className="pv-node-status"
                    fill={
                      /online|healthy|active|connected|monitored/i.test(
                        status,
                      ) &&
                      !/offline|inactive|disconnected|unmonitored/i.test(status)
                        ? '#349782'
                        : /alert|critical|warning|degraded/i.test(status)
                          ? '#de956d'
                          : '#8c8b9b'
                    }
                  />
                )}
                <text className="pv-device-label" y="36" textAnchor="middle">
                  {label}
                </text>
              </g>
            )
          })}
        </g>
      </svg>
      <div className="pv-map-footer">
        <span>
          {nodes.length} {nodes.length === 1 ? 'device' : 'devices'} ·{' '}
          {links.length} {links.length === 1 ? 'link' : 'links'}
        </span>
        <div className="pv-map-controls" aria-label="Map controls">
          <button
            type="button"
            onClick={() => zoom(-0.2)}
            disabled={scale <= 0.6}
            aria-label="Zoom out"
          >
            −
          </button>
          <span aria-live="polite">{Math.round(scale * 100)}%</span>
          <button
            type="button"
            onClick={() => zoom(0.2)}
            disabled={scale >= 3}
            aria-label="Zoom in"
          >
            +
          </button>
          <button
            type="button"
            onClick={reset}
            aria-label="Reset map view"
            title="Reset map view"
          >
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="M6 3H3v3m7-3h3v3m-3 7h3v-3m-7 3H3v-3" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  )
}
