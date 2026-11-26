import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api'

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
})

// Request interceptor: injects JWT Bearer token if present
apiClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    try {
      const token = localStorage.getItem('kronos-token')
      if (token && config.headers) {
        config.headers.Authorization = `Bearer ${token}`
      }
    } catch {
      // LocalStorage access fallback
    }
    return config
  },
  (error) => Promise.reject(error)
)

// Response interceptor: catches 401 and normalizes error messages
apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError<{ detail?: string | Array<{ msg: string }> }>) => {
    if (error.response?.status === 401 && !error.config?.url?.includes('/auth/login')) {
      // Clear expired credentials
      try {
        localStorage.removeItem('kronos-token')
        localStorage.removeItem('kronos-user')
      } catch {}
      // Emit auth expiration event for stores
      window.dispatchEvent(new CustomEvent('kronos:auth-expired'))
    }

    // Extract helpful backend message
    let message = 'An unexpected network error occurred'
    if (error.response?.data?.detail) {
      const detail = error.response.data.detail
      if (typeof detail === 'string') {
        message = detail
      } else if (Array.isArray(detail) && detail.length > 0) {
        message = detail.map((d) => d.msg).join('; ')
      } else if (typeof detail === 'object' && detail !== null && typeof (detail as any).error === 'string') {
        message = (detail as any).error
      }
    } else if (error.message) {
      message = error.message
    }

    const wrapped = new Error(message) as Error & {
      status?: number
      data?: any
      response?: AxiosError['response']
    }
    wrapped.status = error.response?.status
    wrapped.data = error.response?.data
    wrapped.response = error.response
    return Promise.reject(wrapped)
  }
)
