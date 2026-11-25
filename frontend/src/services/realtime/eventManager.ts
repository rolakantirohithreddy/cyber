/**
 * Centralized Real-Time Event Stream Manager for KRONOS.
 * Connects to /events/stream via Server-Sent Events, handles heartbeats,
 * reconnects with Last-Event-ID, and normalizes named backend SSE channels.
 */

import { useEffect } from 'react'

export type RealtimeEventType =
  | 'incident'
  | 'traffic'
  | 'mitigation'
  | 'system'
  | 'lab_status'
  | 'replay_progress'
  | 'replay_status'
  | 'device_update'
  | 'all'

export type ConnectionState = 'connected' | 'connecting' | 'reconnecting' | 'disconnected'

export interface RealtimeEvent<T = any> {
  id: number
  event_type: string
  raw_event_type?: string
  data: T
  timestamp: string
}

type EventListener<T = any> = (event: RealtimeEvent<T>) => void
type StateListener = (state: ConnectionState) => void

const BACKEND_SSE_EVENTS: Array<{ sseName: string; category: RealtimeEventType }> = [
  { sseName: 'incident', category: 'incident' },
  { sseName: 'incident_created', category: 'incident' },
  { sseName: 'incident_updated', category: 'incident' },
  { sseName: 'traffic', category: 'traffic' },
  { sseName: 'traffic_telemetry', category: 'traffic' },
  { sseName: 'mitigation', category: 'mitigation' },
  { sseName: 'mitigation_applied', category: 'mitigation' },
  { sseName: 'mitigation_rolled_back', category: 'mitigation' },
  { sseName: 'system', category: 'system' },
  { sseName: 'heartbeat', category: 'system' },
  { sseName: 'lab_status', category: 'lab_status' },
  { sseName: 'replay_progress', category: 'replay_progress' },
  { sseName: 'replay_status', category: 'replay_status' },
  { sseName: 'device_update', category: 'device_update' },
]

class RealtimeEventManager {
  private eventSource: EventSource | null = null
  private listeners: Map<RealtimeEventType, Set<EventListener>> = new Map()
  private stateListeners: Set<StateListener> = new Set()
  private connectionState: ConnectionState = 'disconnected'
  private lastEventId: number = 0
  private reconnectAttempts = 0
  private maxReconnectDelay = 15000
  private reconnectTimer: any = null
  private heartbeatTimeoutTimer: any = null
  private readonly heartbeatTimeoutMs = 40000 // Backend sends heartbeat every 15s

  private eventHistory: RealtimeEvent[] = []
  private maxHistorySize = 100

  constructor() {
    const channels: RealtimeEventType[] = [
      'all',
      'incident',
      'traffic',
      'mitigation',
      'system',
      'lab_status',
      'replay_progress',
      'replay_status',
      'device_update',
    ]
    channels.forEach((ch) => this.listeners.set(ch, new Set()))
  }

  public getState(): ConnectionState {
    return this.connectionState
  }

  public getHistory(): RealtimeEvent[] {
    return [...this.eventHistory]
  }

  public onStateChange(listener: StateListener): () => void {
    this.stateListeners.add(listener)
    listener(this.connectionState)
    return () => {
      this.stateListeners.delete(listener)
    }
  }

  public subscribe<T = any>(
    eventType: RealtimeEventType,
    listener: EventListener<T>
  ): () => void {
    let set = this.listeners.get(eventType)
    if (!set) {
      set = new Set()
      this.listeners.set(eventType, set)
    }
    set.add(listener)

    if (this.connectionState === 'disconnected') {
      this.connect()
    }

    return () => {
      set?.delete(listener)
    }
  }

  public connect(): void {
    if (this.eventSource || this.connectionState === 'connected') return

    const token = typeof window !== 'undefined' ? localStorage.getItem('kronos-token') : null
    if (!token) {
      this.setState('disconnected')
      return
    }

    this.setState(this.reconnectAttempts === 0 ? 'connecting' : 'reconnecting')

    const base = import.meta.env.VITE_API_BASE_URL || '/api'
    const params = new URLSearchParams()
    if (this.lastEventId > 0) params.set('last_event_id', String(this.lastEventId))
    params.set('token', token)
    const url = `${base}/events/stream?${params.toString()}`

    try {
      this.eventSource = new EventSource(url)

      this.eventSource.onopen = () => {
        this.reconnectAttempts = 0
        this.setState('connected')
        this.resetHeartbeatTimer()
      }

      BACKEND_SSE_EVENTS.forEach(({ sseName, category }) => {
        this.eventSource?.addEventListener(sseName, (e: MessageEvent) => {
          this.resetHeartbeatTimer()
          if (sseName === 'heartbeat') return
          this.handleIncomingEvent(category, sseName, e)
        })
      })

      this.eventSource.onmessage = (e: MessageEvent) => {
        this.resetHeartbeatTimer()
        if (e.data && e.data !== 'heartbeat') {
          try {
            const parsed = JSON.parse(e.data)
            const cat = (parsed.event_type || 'system') as RealtimeEventType
            this.handleIncomingEvent(cat, parsed.event_type || 'system', e)
          } catch {}
        }
      }

      this.eventSource.onerror = () => {
        this.handleDisconnect()
      }
    } catch {
      this.handleDisconnect()
    }
  }

  private handleIncomingEvent(
    eventType: RealtimeEventType,
    rawEventType: string,
    e: MessageEvent
  ) {
    try {
      const data = typeof e.data === 'string' ? JSON.parse(e.data) : e.data
      const eventId = e.lastEventId ? parseInt(e.lastEventId, 10) : data?.id || Date.now()
      if (eventId > this.lastEventId) {
        this.lastEventId = eventId
      }

      const rtEvent: RealtimeEvent = {
        id: eventId,
        event_type: eventType,
        raw_event_type: rawEventType,
        data,
        timestamp: data?.timestamp || new Date().toISOString(),
      }

      if (rawEventType !== 'heartbeat') {
        this.eventHistory.unshift(rtEvent)
        if (this.eventHistory.length > this.maxHistorySize) {
          this.eventHistory.pop()
        }
      }

      this.listeners.get(eventType)?.forEach((fn) => {
        try {
          fn(rtEvent)
        } catch (err) {
          console.error(`Error in event listener for ${eventType}:`, err)
        }
      })

      this.listeners.get('all')?.forEach((fn) => {
        try {
          fn(rtEvent)
        } catch (err) {
          console.error('Error in general event listener:', err)
        }
      })
    } catch (err) {
      console.warn('Failed to parse SSE event data:', err)
    }
  }

  private resetHeartbeatTimer() {
    if (this.heartbeatTimeoutTimer) {
      clearTimeout(this.heartbeatTimeoutTimer)
    }
    this.heartbeatTimeoutTimer = setTimeout(() => {
      this.handleDisconnect()
    }, this.heartbeatTimeoutMs)
  }

  private handleDisconnect() {
    if (this.eventSource) {
      this.eventSource.close()
      this.eventSource = null
    }
    if (this.heartbeatTimeoutTimer) {
      clearTimeout(this.heartbeatTimeoutTimer)
      this.heartbeatTimeoutTimer = null
    }

    this.setState('disconnected')

    const token = typeof window !== 'undefined' ? localStorage.getItem('kronos-token') : null
    if (!token) return

    this.reconnectAttempts++
    const delay = Math.min(1000 * Math.pow(1.5, this.reconnectAttempts), this.maxReconnectDelay)

    if (this.reconnectTimer) clearTimeout(this.reconnectTimer)
    this.reconnectTimer = setTimeout(() => {
      this.connect()
    }, delay)
  }

  public disconnect(): void {
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer)
    if (this.heartbeatTimeoutTimer) clearTimeout(this.heartbeatTimeoutTimer)
    if (this.eventSource) {
      this.eventSource.close()
      this.eventSource = null
    }
    this.reconnectAttempts = 0
    this.setState('disconnected')
  }

  private setState(state: ConnectionState) {
    if (this.connectionState !== state) {
      this.connectionState = state
      this.stateListeners.forEach((fn) => fn(state))
    }
  }
}

export const realtimeManager = new RealtimeEventManager()

export function useEventStream<T = any>(
  eventType: RealtimeEventType,
  callback: (event: RealtimeEvent<T>) => void
): void {
  useEffect(() => {
    const unsubscribe = realtimeManager.subscribe(eventType, callback)
    return () => {
      unsubscribe()
    }
  }, [eventType, callback])
}
