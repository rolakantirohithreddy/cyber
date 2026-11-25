import React, { useEffect, useRef } from 'react'
import { useThemeStore } from '@/stores/themeStore'

interface NodePoint {
  x: number
  y: number
  vx: number
  vy: number
  radius: number
  tier: 'core' | 'agent' | 'edge'
  label?: string
}

export const HeroNetworkCanvas: React.FC<{ className?: string }> = ({ className = '' }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const resolvedTheme = useThemeStore((s) => s.resolvedTheme)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    let animId = 0
    let width = 0
    let height = 0
    let pointer = { x: 0.5, y: 0.5, active: false }

    const nodes: NodePoint[] = [
      { x: 0.5, y: 0.48, vx: 0, vy: 0, radius: 11, tier: 'core', label: 'KRONOS AI' },
      { x: 0.34, y: 0.3, vx: 0.00018, vy: -0.00012, radius: 6, tier: 'agent', label: 'XGBoost' },
      { x: 0.66, y: 0.31, vx: -0.00014, vy: 0.00015, radius: 6, tier: 'agent', label: 'TreeSHAP' },
      { x: 0.31, y: 0.65, vx: 0.00015, vy: 0.00012, radius: 6, tier: 'agent', label: '6 Agents' },
      { x: 0.68, y: 0.66, vx: -0.00016, vy: -0.00014, radius: 6, tier: 'agent', label: 'RAG KB' },
      { x: 0.5, y: 0.2, vx: 0.00012, vy: 0.0001, radius: 5.5, tier: 'agent', label: 'Safety Gate' },
      { x: 0.16, y: 0.22, vx: 0.00022, vy: 0.00018, radius: 4, tier: 'edge' },
      { x: 0.14, y: 0.52, vx: -0.00018, vy: 0.0002, radius: 4.5, tier: 'edge' },
      { x: 0.19, y: 0.8, vx: 0.0002, vy: -0.00018, radius: 4, tier: 'edge' },
      { x: 0.84, y: 0.23, vx: -0.00021, vy: 0.00015, radius: 4.5, tier: 'edge' },
      { x: 0.87, y: 0.53, vx: -0.00015, vy: -0.00022, radius: 4, tier: 'edge' },
      { x: 0.81, y: 0.82, vx: 0.00017, vy: -0.00016, radius: 4.5, tier: 'edge' },
      { x: 0.5, y: 0.84, vx: -0.00016, vy: 0.00014, radius: 4, tier: 'edge' },
    ]

    const pulses = Array.from({ length: 14 }, (_, i) => ({
      from: i % 5 === 0 ? 0 : (i % 5) + 1,
      to: (i + 3) % nodes.length,
      progress: (i * 0.17) % 1,
      speed: 0.004 + (i % 3) * 0.0015,
    }))

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      width = rect.width
      height = rect.height
      canvas.width = Math.max(1, Math.floor(width * dpr))
      canvas.height = Math.max(1, Math.floor(height * dpr))
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    resize()
    window.addEventListener('resize', resize)

    const onMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect()
      pointer = {
        x: (e.clientX - rect.left) / Math.max(1, rect.width),
        y: (e.clientY - rect.top) / Math.max(1, rect.height),
        active: true,
      }
    }
    const onLeave = () => {
      pointer.active = false
    }
    canvas.addEventListener('pointermove', onMove)
    canvas.addEventListener('pointerleave', onLeave)

    const draw = () => {
      const isDark = resolvedTheme === 'dark'
      ctx.clearRect(0, 0, width, height)

      // Ambient fluid multi-stop backdrop inside artwork
      const bgGrad = ctx.createRadialGradient(
        width * 0.5,
        height * 0.48,
        width * 0.05,
        width * 0.5,
        height * 0.5,
        width * 0.6
      )
      if (isDark) {
        bgGrad.addColorStop(0, 'rgba(99, 102, 241, 0.24)')
        bgGrad.addColorStop(0.5, 'rgba(56, 189, 248, 0.10)')
        bgGrad.addColorStop(1, 'rgba(11, 11, 20, 0)')
      } else {
        bgGrad.addColorStop(0, 'rgba(91, 76, 245, 0.16)')
        bgGrad.addColorStop(0.5, 'rgba(14, 165, 233, 0.12)')
        bgGrad.addColorStop(1, 'rgba(246, 247, 251, 0)')
      }
      ctx.fillStyle = bgGrad
      ctx.fillRect(0, 0, width, height)

      // Orbital intelligence guide rings
      const cx = width * 0.5
      const cy = height * 0.48
      const baseR = Math.min(width, height)
      ;[0.22, 0.34, 0.45].forEach((ratio, idx) => {
        ctx.beginPath()
        ctx.arc(cx, cy, baseR * ratio, 0, Math.PI * 2)
        ctx.strokeStyle = isDark
          ? `rgba(148, 163, 184, ${0.14 - idx * 0.03})`
          : `rgba(79, 70, 229, ${0.14 - idx * 0.03})`
        ctx.setLineDash(idx === 1 ? [6, 8] : [])
        ctx.lineWidth = 1
        ctx.stroke()
        ctx.setLineDash([])
      })

      if (!prefersReducedMotion) {
        nodes.forEach((n, idx) => {
          if (idx === 0) return
          n.x += n.vx
          n.y += n.vy
          if (n.x < 0.08 || n.x > 0.92) n.vx *= -1
          if (n.y < 0.1 || n.y > 0.9) n.vy *= -1
          if (pointer.active) {
            const dx = pointer.x - n.x
            const dy = pointer.y - n.y
            n.x += dx * 0.0012
            n.y += dy * 0.0012
          }
        })
      }

      // Draw graceful quadratic curves between connected layers
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const a = nodes[i]
          const b = nodes[j]
          const dx = (a.x - b.x) * width
          const dy = (a.y - b.y) * height
          const dist = Math.hypot(dx, dy)
          const maxDist = Math.min(width, height) * 0.48
          if (dist < maxDist && (a.tier !== 'edge' || b.tier !== 'edge')) {
            const alpha = (1 - dist / maxDist) * (isDark ? 0.32 : 0.25)
            const grad = ctx.createLinearGradient(a.x * width, a.y * height, b.x * width, b.y * height)
            grad.addColorStop(0, isDark ? `rgba(167, 139, 250, ${alpha})` : `rgba(91, 76, 245, ${alpha})`)
            grad.addColorStop(1, isDark ? `rgba(56, 189, 248, ${alpha})` : `rgba(2, 132, 199, ${alpha})`)
            ctx.beginPath()
            ctx.moveTo(a.x * width, a.y * height)
            ctx.quadraticCurveTo(
              (a.x * width + b.x * width) * 0.5 + (i % 2 === 0 ? 12 : -12),
              (a.y * height + b.y * height) * 0.5 - 10,
              b.x * width,
              b.y * height
            )
            ctx.strokeStyle = grad
            ctx.lineWidth = a.tier === 'core' || b.tier === 'core' ? 1.6 : 1.0
            ctx.stroke()
          }
        }
      }

      // Animated light pulses traveling along links
      pulses.forEach((p) => {
        if (!prefersReducedMotion) {
          p.progress = (p.progress + p.speed) % 1
        }
        const a = nodes[p.from]
        const b = nodes[p.to]
        if (!a || !b) return
        const px = (a.x + (b.x - a.x) * p.progress) * width
        const py = (a.y + (b.y - a.y) * p.progress) * height
        ctx.beginPath()
        ctx.arc(px, py, 2.4, 0, Math.PI * 2)
        ctx.fillStyle = isDark ? 'rgba(45, 212, 191, 0.9)' : 'rgba(2, 132, 199, 0.85)'
        ctx.fill()
      })

      // Draw nodes and crisp semantic labels
      nodes.forEach((n) => {
        const nx = n.x * width
        const ny = n.y * height

        if (n.tier === 'core') {
          const halo = ctx.createRadialGradient(nx, ny, 4, nx, ny, 38)
          halo.addColorStop(0, isDark ? 'rgba(56, 189, 248, 0.45)' : 'rgba(91, 76, 245, 0.35)')
          halo.addColorStop(1, 'rgba(0,0,0,0)')
          ctx.fillStyle = halo
          ctx.beginPath()
          ctx.arc(nx, ny, 38, 0, Math.PI * 2)
          ctx.fill()
        }

        ctx.beginPath()
        ctx.arc(nx, ny, n.radius, 0, Math.PI * 2)
        ctx.fillStyle =
          n.tier === 'core'
            ? isDark
              ? '#A78BFA'
              : '#4F46E5'
            : n.tier === 'agent'
            ? isDark
              ? '#38BDF8'
              : '#0284C7'
            : isDark
            ? '#2DD4BF'
            : '#0D9488'
        ctx.fill()

        ctx.lineWidth = 2
        ctx.strokeStyle = isDark ? '#141422' : '#FFFFFF'
        ctx.stroke()

        if (n.label) {
          ctx.font = '600 11px Inter, system-ui, sans-serif'
          ctx.fillStyle = isDark ? '#E2E8F0' : '#1E293B'
          ctx.textAlign = 'center'
          ctx.fillText(n.label, nx, ny + n.radius + 15)
        }
      })

      if (!prefersReducedMotion) {
        animId = window.requestAnimationFrame(draw)
      }
    }

    draw()

    return () => {
      window.removeEventListener('resize', resize)
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerleave', onLeave)
      if (animId) window.cancelAnimationFrame(animId)
    }
  }, [resolvedTheme])

  return (
    <div
      className={`relative rounded-2xl border border-border-subtle bg-canvas-primary/80 shadow-panel overflow-hidden ${className}`}
    >
      <canvas
        ref={canvasRef}
        className="w-full h-[360px] sm:h-[430px] block"
        aria-label="Interactive visualization of KRONOS multi-agent IoT network intelligence"
      />
      <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-[11px] font-medium text-text-secondary pointer-events-none">
        <span className="px-2.5 py-1 rounded-full bg-canvas-primary/90 border border-border-subtle backdrop-blur-sm">
          Two-Stage Detection &amp; TreeSHAP Graph
        </span>
        <span className="px-2.5 py-1 rounded-full bg-canvas-primary/90 border border-border-subtle backdrop-blur-sm">
          Move pointer to interact
        </span>
      </div>
    </div>
  )
}
