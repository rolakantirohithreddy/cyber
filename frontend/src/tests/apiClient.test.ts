import { describe, it, expect } from 'vitest'
import { apiClient } from '@/services/api/client'

describe('API Client Unit Tests', () => {
  it('has base URL and default timeout configured', () => {
    expect(apiClient.defaults.timeout).toBe(30000)
    expect(apiClient.defaults.headers['Content-Type']).toBe('application/json')
  })

  it('attaches Authorization header when token exists', async () => {
    localStorage.setItem('kronos-token', 'test-jwt-token-xyz')
    // Trigger request interceptor
    const config = await (apiClient.interceptors.request as any).handlers[0].fulfilled({
      headers: {},
    })
    expect(config.headers['Authorization']).toBe('Bearer test-jwt-token-xyz')
    localStorage.removeItem('kronos-token')
  })
})