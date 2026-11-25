import React, { useEffect, useRef, useState } from 'react'
import { Terminal as XTerm } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import '@xterm/xterm/css/xterm.css'
import { getLabLogsApi } from '@/services/api/simulation'
import { useAuthStore } from '@/stores/authStore'
import { cn } from '@/utils/cn'

interface XTermPanelProps {
  channel: 'device' | 'test'
  clearNonce: number
  isRunning: boolean
  className?: string
}

function formatAnsiLine(line: string): string {
  if (line.includes('[ERROR]') || line.includes('[BLOCKED]') || line.includes('Incident #')) {
    return `\x1b[38;5;203m${line}\x1b[0m`
  }
  if (line.includes('[HEARTBEAT') || line.includes('[DONE]') || line.includes('Benign')) {
    return `\x1b[38;5;78m${line}\x1b[0m`
  }
  if (line.includes('[BIND]') || line.includes('[INIT]') || line.includes('[START]')) {
    return `\x1b[38;5;81m${line}\x1b[0m`
  }
  if (line.includes('[BURST')) {
    return `\x1b[38;5;221m${line}\x1b[0m`
  }
  return line
}

export const XTermPanel: React.FC<XTermPanelProps> = ({
  channel,
  clearNonce,
  isRunning,
  className,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const termRef = useRef<XTerm | null>(null)
  const fitRef = useRef<FitAddon | null>(null)
  const writtenCountRef = useRef(0)
  const [fallbackLines, setFallbackLines] = useState<string[]>([])
  const [xtermReady, setXtermReady] = useState(true)
  const [wsConnected, setWsConnected] = useState(false)
  const { token } = useAuthStore()

  // Initialize xterm.js once cleanly
  useEffect(() => {
    const el = containerRef.current
    if (!el) return

    let term: XTerm | null = null
    let fit: FitAddon | null = null
    let observer: ResizeObserver | null = null

    try {
      term = new XTerm({
        convertEol: true,
        disableStdin: true,
        cursorBlink: false,
        scrollback: 2500,
        fontSize: 12,
        fontFamily: '"JetBrains Mono", Consolas, "Courier New", monospace',
        theme: {
          background: '#090d16',
          foreground: '#d7e2f1',
          cursor: '#22d3ee',
          selectionBackground: 'rgba(34, 211, 238, 0.25)',
        },
      })
      fit = new FitAddon()
      term.loadAddon(fit)
      term.open(el)
      fit.fit()
      termRef.current = term
      fitRef.current = fit
      setXtermReady(true)

      observer = new ResizeObserver(() => {
        try {
          fit?.fit()
        } catch {}
      })
      observer.observe(el)
    } catch {
      setXtermReady(false)
    }

    return () => {
      observer?.disconnect()
      try {
        term?.dispose()
      } catch {}
      termRef.current = null
      fitRef.current = null
    }
  }, [])

  // Handle explicit Clear action
  useEffect(() => {
    writtenCountRef.current = 0
    setFallbackLines([])
    try {
      termRef.current?.clear()
    } catch {}
  }, [clearNonce])

  // Stream over WebSocket with automatic polling fallback
  useEffect(() => {
    if (!token) return
    let closed = false
    let ws: WebSocket | null = null
    let pollTimer: number | null = null

    const writeLine = (raw: string) => {
      if (!raw) return
      setFallbackLines((prev) => [...prev.slice(-400), raw])
      if (termRef.current) {
        termRef.current.writeln(formatAnsiLine(raw))
      }
    }

    const startPollingFallback = () => {
      if (pollTimer !== null) return
      const poll = async () => {
        if (closed) return
        try {
          const res = await getLabLogsApi(channel)
          const lines = res.lines || []
          if (lines.length < writtenCountRef.current) {
            writtenCountRef.current = 0
            termRef.current?.clear()
          }
          const delta = lines.slice(writtenCountRef.current)
          if (delta.length > 0) {
            delta.forEach(writeLine)
            writtenCountRef.current = lines.length
          }
        } catch {}
      }
      poll()
      pollTimer = window.setInterval(poll, isRunning ? 1000 : 2500)
    }

    try {
      const apiBase = import.meta.env.VITE_API_BASE_URL || '/api'
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
      const wsBase = apiBase.startsWith('http')
        ? apiBase.replace(/^http/, 'ws')
        : `${proto}//${window.location.host}${apiBase}`
      const url = `${wsBase}/simulation/ws/lab?channel=${channel}&token=${encodeURIComponent(token)}`

      ws = new WebSocket(url)
      ws.onopen = () => {
        if (closed) return
        setWsConnected(true)
        writtenCountRef.current = 0
        termRef.current?.clear()
        setFallbackLines([])
      }
      ws.onmessage = (evt) => {
        if (closed || !evt.data) return
        writeLine(String(evt.data))
        writtenCountRef.current += 1
      }
      ws.onerror = () => {
        if (!closed) {
          setWsConnected(false)
          startPollingFallback()
        }
      }
      ws.onclose = () => {
        if (!closed) {
          setWsConnected(false)
          startPollingFallback()
        }
      }
    } catch {
      startPollingFallback()
    }

    return () => {
      closed = true
      if (pollTimer !== null) window.clearInterval(pollTimer)
      try {
        ws?.close()
      } catch {}
    }
  }, [channel, token, isRunning])

  return (
    <div className={cn('relative rounded-lg border border-border-subtle bg-[#090d16] overflow-hidden', className)}>
      <div className="flex items-center justify-between px-3 py-1.5 bg-[#0e1422] border-b border-slate-800/80 text-[10px] font-mono text-slate-400">
        <span>stdout · {channel === 'device' ? 'virtual_iot_devices_proc.py' : 'security_test_proc.py'}</span>
        <span className={wsConnected ? 'text-emerald-400' : 'text-amber-400'}>
          {wsConnected ? '● WS LIVE STREAM' : '● STREAM BUFFER'}
        </span>
      </div>
      <div ref={containerRef} className={cn('h-[300px] w-full p-2', !xtermReady && 'hidden')} />
      {!xtermReady && (
        <pre className="h-[300px] w-full p-3 overflow-y-auto font-mono text-xs text-slate-200 whitespace-pre-wrap">
          {fallbackLines.length ? fallbackLines.join('\n') : 'Waiting for process output...'}
        </pre>
      )}
    </div>
  )
}
