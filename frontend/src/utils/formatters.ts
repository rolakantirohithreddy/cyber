/**
 * Utility formatters for telemetry, timestamps, numbers, and attack terminology.
 */

function parseUtcIso(isoString: string): Date {
  const s = isoString.trim()
  // FastAPI serializes naive UTC datetimes without 'Z'; append 'Z' so local timezone displays accurately
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(s) && !s.endsWith('Z') && !/[+-]\d{2}:?\d{2}$/.test(s)) {
    return new Date(`${s}Z`)
  }
  return new Date(s)
}

export function formatTimestamp(isoString: string | null | undefined): string {
  if (!isoString) return '—'
  try {
    const d = parseUtcIso(isoString)
    if (isNaN(d.getTime())) return isoString
    return new Intl.DateTimeFormat('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
      month: 'short',
      day: 'numeric',
    }).format(d)
  } catch {
    return isoString
  }
}

export function formatTimeOnly(isoString: string | null | undefined): string {
  if (!isoString) return '—'
  try {
    const d = parseUtcIso(isoString)
    if (isNaN(d.getTime())) return isoString
    return new Intl.DateTimeFormat('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(d)
  } catch {
    return isoString
  }
}

export function formatRelativeTime(isoString: string | null | undefined): string {
  if (!isoString) return '—'
  try {
    const d = parseUtcIso(isoString)
    const now = new Date()
    const diffSecs = Math.round((now.getTime() - d.getTime()) / 1000)
    if (diffSecs < 10) return 'Just now'
    if (diffSecs < 60) return `${diffSecs}s ago`
    if (diffSecs < 3600) return `${Math.floor(diffSecs / 60)}m ago`
    if (diffSecs < 86400) return `${Math.floor(diffSecs / 3600)}h ago`
    return `${Math.floor(diffSecs / 86400)}d ago`
  } catch {
    return isoString
  }
}

export const formatTimeAgo = formatRelativeTime

export function getSeverityVariant(
  severity: string | null | undefined
): 'danger' | 'warning' | 'info' | 'neutral' {
  const s = severity?.toLowerCase() || ''
  if (s === 'critical' || s === 'high') return 'danger'
  if (s === 'medium') return 'warning'
  if (s === 'low') return 'info'
  return 'neutral'
}

export function formatNumber(val: number | null | undefined, decimals = 0): string {
  if (val === null || val === undefined || isNaN(val)) return '—'
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(val)
}

export function formatPercent(val: number | null | undefined, decimals = 1): string {
  if (val === null || val === undefined || isNaN(val)) return '—'
  const normalized = val <= 1 && val > 0 ? val * 100 : val
  return `${normalized.toFixed(decimals)}%`
}

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || isNaN(bytes)) return '—'
  if (bytes === 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`
}

export function formatLatencyMs(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || isNaN(ms)) return '—'
  if (ms < 1) return '< 1 ms'
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)} s`
  return `${ms.toFixed(1)} ms`
}

export function describeAttackPlainly(attackType: string | null | undefined): string {
  const a = (attackType || '').toLowerCase()
  if (a.includes('syn') || a.includes('ddos')) {
    return 'A flood of connection requests intended to overwhelm a device and make it unresponsive.'
  }
  if (a.includes('udp') || a.includes('flood')) {
    return 'High-volume data packets rapidly sent at a target port to exhaust bandwidth or processing capacity.'
  }
  if (a.includes('mirai')) {
    return 'Automated botnet activity attempting to infect or coordinate smart devices for coordinated attacks.'
  }
  if (a.includes('scan') || a.includes('recon') || a.includes('discovery')) {
    return 'Network probing searching for open ports, active services, or weak entry points on connected devices.'
  }
  if (a.includes('brute') || a.includes('cred') || a.includes('dictionary')) {
    return 'Repeated automated sign-in guesses attempting to break into a device interface.'
  }
  if (a.includes('spoof') || a.includes('arp') || a.includes('mitm')) {
    return 'Impersonation behavior trying to intercept or redirect network communications between devices.'
  }
  if (a.includes('benign') || a.includes('normal')) {
    return 'Expected, healthy device communication matching baseline network patterns.'
  }
  return 'Unusual network traffic pattern flagged by the two-stage AI detector for inspection.'
}
