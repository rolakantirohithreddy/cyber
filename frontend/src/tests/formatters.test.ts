import { describe, it, expect } from 'vitest'
import {
  formatBytes,
  formatPercent,
  formatRelativeTime,
  formatTimeAgo,
  getSeverityVariant,
  formatNumber,
} from '@/utils/formatters'

describe('Formatters Unit Tests', () => {
  it('correctly formats bytes into human-readable units', () => {
    expect(formatBytes(0)).toBe('0 B')
    expect(formatBytes(1024)).toBe('1.0 KB')
    expect(formatBytes(1048576)).toBe('1.0 MB')
    expect(formatBytes(1073741824)).toBe('1.0 GB')
  })

  it('correctly formats percentages', () => {
    expect(formatPercent(0.9942)).toBe('99.4%')
    expect(formatPercent(1.0)).toBe('100.0%')
    expect(formatPercent(0)).toBe('0.0%')
  })

  it('correctly formats relative time', () => {
    const now = new Date().toISOString()
    expect(formatRelativeTime(now)).toBe('Just now')
    expect(formatTimeAgo(now)).toBe('Just now')
  })

  it('maps severity levels to appropriate badge variants', () => {
    expect(getSeverityVariant('CRITICAL')).toBe('danger')
    expect(getSeverityVariant('high')).toBe('danger')
    expect(getSeverityVariant('Medium')).toBe('warning')
    expect(getSeverityVariant('Low')).toBe('info')
    expect(getSeverityVariant('unknown')).toBe('neutral')
  })

  it('formats numbers with thousand separators and decimals', () => {
    expect(formatNumber(12500)).toBe('12,500')
    expect(formatNumber(12500.555, 2)).toBe('12,500.56')
  })
})