import React, { useEffect, useRef, useState } from 'react'
import { Terminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import '@xterm/xterm/css/xterm.css'
import { CornerDownLeft, Download, Trash2, Wifi } from 'lucide-react'
import { cn } from '@/utils/cn'

interface XTermPanelProps {
  channel: 'device' | 'test'
  title: string
  subtitle?: string
  status?: string
  interactive?: boolean
  commandValue?: string
  onCommandChange?: (cmd: string) => void
  onSubmitCommand?: (cmd: string) => Promise<void> | void
  isExecuting?: boolean
  lastExitCode?: number | null
  lines?: string[]
  onClear?: () => void
  onDownload?: () => void
  headerActions?: React.ReactNode
}

function colorizeLine(line: string): string {
  if (line.includes('[ERROR]') || line.includes('[BLOCKED]') || line.includes('[REJECTED]') || line.includes('[CAMERA ERROR]')) {
    return `\x1b[38;5;203m${line}\x1b[0m`
  }
  if (line.includes('[SIGNAL]') || line.includes('[BUSY]') || line.includes('[STOP]')) {
    return `\x1b[38;5;215m${line}\x1b[0m`
  }
  if (line.includes('[CAMERA') || line.includes('[NORMAL-HTTP') || line.includes('[BIND]')) {
    return `\x1b[38;5;79m${line}\x1b[0m`
  }
  if (line.includes('[RESULT]') || line.includes('ML=') || line.includes('[EXEC]')) {
    return `\x1b[38;5;141m${line}\x1b[0m`
  }
  if (line.startsWith('operator@kronos-lab')) {
    return `\x1b[38;5;117m${line}\x1b[0m`
  }
  return `\x1b[38;5;252m${line}\x1b[0m`
}

export const XTermPanel: React.FC<XTermPanelProps> = ({
  channel,
  title,
  subtitle,
  status = 'stopped',
  interactive = false,
  commandValue = '',
  onCommandChange,
  onSubmitCommand,
  isExecuting = false,
  lastExitCode = null,
  lines = [],
  onClear,
  onDownload,
  headerActions,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const termRef = useRef<Terminal | null>(null)
  const fitRef = useRef<FitAddon | null>(null)
  const printedCountRef = useRef(0)
  const wsRef = useRef<WebSocket | null>(null)
  const [wsConnected, setWsConnected] = useState(false)
  const [history, setHistory] = useState<string[]>([])
  const [historyIndex, setHistoryIndex] = useState(-1)

  useEffect(() => {
    const el = containerRef.current
    if (!el) return

    const term = new Terminal({
      cursorBlink: interactive,
      disableStdin: !interactive,
      convertEol: true,
      fontFamily: '"JetBrains Mono", "Fira Code", Consolas, monospace',
      fontSize: 12.5,
      lineHeight: 1.4,
      scrollback: 2000,
      theme: {
        background: '#15151F',
        foreground: '#E5E3F7',
        cursor: '#8657FF',
        selectionBackground: 'rgba(134, 87, 255, 0.35)',
      },
    })
    const fit = new FitAddon()
    term.loadAddon(fit)
    term.open(el)
    try {
      fit.fit()
    } catch {}

    term.writeln(`\x1b[38;5;141m=== ${title} ===\x1b[0m`)
    if (!interactive) {
      term.writeln('\x1b[38;5;245mStreaming real stdout logs from 127.0.0.1 loopback daemon...\x1b[0m')
    } else {
      term.writeln('\x1b[38;5;245mRestricted KRONOS Lab Shell active. Type "kronos-lab help" or choose a scenario above.\x1b[0m')
    }

    termRef.current = term
    fitRef.current = fit
    printedCountRef.current = 0

    const resizeObs = new ResizeObserver(() => {
      try {
        fit.fit()
      } catch {}
    })
    resizeObs.observe(el)

    return () => {
      resizeObs.disconnect()
      term.dispose()
      termRef.current = null
    }
  }, [title, interactive])

  // WebSocket live stdout subscription
  useEffect(() => {
    const token = localStorage.getItem('kronos-token')
    if (!token) return

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    const wsUrl = `${proto}//${window.location.host}/api/simulation/ws/lab?channel=${channel}&token=${encodeURIComponent(token)}`
    let active = true

    try {
      const ws = new WebSocket(wsUrl)
      wsRef.current = ws
      ws.onopen = () => {
        if (active) setWsConnected(true)
      }
      ws.onclose = () => {
        if (active) setWsConnected(false)
      }
      ws.onerror = () => {
        if (active) setWsConnected(false)
      }
      ws.onmessage = (evt) => {
        if (!active || !termRef.current || !evt.data) return
        const text = String(evt.data).trimEnd()
        if (text) {
          termRef.current.writeln(colorizeLine(text))
        }
      }
    } catch {}

    return () => {
      active = false
      wsRef.current?.close()
      wsRef.current = null
    }
  }, [channel])

  // Fallback incremental render from polled REST logs when WS is disconnected or cleared
  useEffect(() => {
    const term = termRef.current
    if (!term) return

    if (lines.length < printedCountRef.current) {
      term.clear()
      printedCountRef.current = 0
    }
    if (!wsConnected && lines.length > printedCountRef.current) {
      for (let i = printedCountRef.current; i < lines.length; i++) {
        term.writeln(colorizeLine(lines[i]))
      }
      printedCountRef.current = lines.length
    } else if (wsConnected) {
      printedCountRef.current = lines.length
    }
  }, [lines, wsConnected])

  const submitCommand = async () => {
    const clean = commandValue.trim()
    if (!clean || !onSubmitCommand || isExecuting) return
    setHistory((prev) => [clean, ...prev.slice(0, 29)])
    setHistoryIndex(-1)
    await onSubmitCommand(clean)
  }

  const handleInputKeyDown = async (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      await submitCommand()
    } else if (e.key === 'ArrowUp' && history.length > 0) {
      e.preventDefault()
      const nextIdx = Math.min(history.length - 1, historyIndex + 1)
      setHistoryIndex(nextIdx)
      onCommandChange?.(history[nextIdx])
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (historyIndex <= 0) {
        setHistoryIndex(-1)
        onCommandChange?.('')
      } else {
        const nextIdx = historyIndex - 1
        setHistoryIndex(nextIdx)
        onCommandChange?.(history[nextIdx])
      }
    }
  }

  return (
    <div className="rounded-[22px] bg-[#191923] border border-[#2E2E44] overflow-hidden shadow-prism-card flex flex-col">
      {/* Dark TryHackMe-inspired Terminal Chrome Header */}
      <div className="px-4 py-3 bg-[#14141D] border-b border-[#2C2C3E] flex flex-wrap items-center justify-between gap-2.5 text-[#F5F3FF]">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-1.5 shrink-0" aria-hidden="true">
            <span className="w-2.5 h-2.5 rounded-full bg-[#FF6B81]" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#FFA477]" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#50B5A4]" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="font-display text-xs sm:text-sm font-bold text-white truncate">
                {title}
              </h3>
              <span
                className={cn(
                  'px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider',
                  status === 'running'
                    ? 'bg-[#50B5A4]/20 text-[#50B5A4]'
                    : status === 'error'
                    ? 'bg-[#FF6B81]/20 text-[#FF6B81]'
                    : 'bg-[#2C2C3E] text-[#B6B5CC]'
                )}
              >
                {status}
              </span>
              {lastExitCode !== null && lastExitCode !== undefined && (
                <span
                  className={cn(
                    'px-2 py-0.5 rounded-full text-[10px] font-mono font-bold',
                    lastExitCode === 0
                      ? 'bg-[#50B5A4]/20 text-[#50B5A4]'
                      : 'bg-[#FF6B81]/20 text-[#FF6B81]'
                  )}
                >
                  exit {lastExitCode}
                </span>
              )}
            </div>
            {subtitle && (
              <p className="text-[11px] text-[#9897B2] truncate">{subtitle}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {headerActions}
          <span
            className={cn(
              'hidden sm:inline-flex items-center gap-1 text-[10px] font-mono px-2 py-1 rounded-lg',
              wsConnected ? 'text-[#50B5A4] bg-[#50B5A4]/10' : 'text-[#9897B2] bg-[#232332]'
            )}
            title={wsConnected ? 'WebSocket live stream connected' : 'REST log sync active'}
          >
            <Wifi className="w-3 h-3" />
            {wsConnected ? 'WS' : 'Poll'}
          </span>
          {onClear && (
            <button
              type="button"
              onClick={() => {
                termRef.current?.clear()
                printedCountRef.current = 0
                onClear()
              }}
              aria-label={`Clear ${title} output`}
              title="Clear terminal"
              className="p-1.5 rounded-lg bg-[#232332] hover:bg-[#2F2F42] text-[#B6B5CC] hover:text-white transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
          {onDownload && (
            <button
              type="button"
              onClick={onDownload}
              aria-label={`Download ${title} logs`}
              title="Download logs"
              className="p-1.5 rounded-lg bg-[#232332] hover:bg-[#2F2F42] text-[#B6B5CC] hover:text-white transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Real xterm.js Viewport */}
      <div
        ref={containerRef}
        className="h-[300px] sm:h-[340px] w-full p-2.5 bg-[#15151F]"
      />

      {/* Interactive TryHackMe-style Command Prompt Bar */}
      {interactive && (
        <div className="px-3.5 py-2.5 bg-[#111119] border-t border-[#2C2C3E] flex items-center gap-2">
          <span className="font-mono text-xs font-bold text-[#50B5A4] shrink-0 select-none">
            operator@kronos-lab:~$
          </span>
          <input
            type="text"
            aria-label="Interactive laboratory terminal command"
            value={commandValue}
            onChange={(e) => onCommandChange?.(e.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder="kronos-lab help (Up/Down history, Enter to run)"
            disabled={isExecuting}
            className="flex-1 bg-transparent font-mono text-xs sm:text-sm text-white placeholder:text-[#6C6B86] focus:outline-none"
          />
          <button
            type="button"
            disabled={isExecuting || !commandValue.trim()}
            onClick={submitCommand}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#7038F5] to-[#8657FF] text-white text-xs font-bold disabled:opacity-45 hover:brightness-110 transition-all shrink-0"
          >
            <CornerDownLeft className="w-3.5 h-3.5" />
            Run
          </button>
        </div>
      )}
    </div>
  )
}
