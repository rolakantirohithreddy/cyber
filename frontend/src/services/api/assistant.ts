import { apiClient } from './client'
import type { ConversationSession } from './types'

export interface AssistantReplyPayload {
  response: string
  reply: string
  provider: 'offline_fallback' | 'gemini'
  model?: string
  used_fallback?: boolean
  fallback_reason?: string | null
  conversation_id: string | null
  sources: string[]
  latency_ms: number
  provider_status?: {
    provider: string
    configured_provider?: string
    model?: string
    status: string
    api_key_configured?: boolean
    supports_streaming?: boolean
    last_error?: string | null
  }
}

export async function askAssistantApi(payload: {
  message: string
  conversation_id?: string
  history?: Array<{ role: string; content: string }>
  context?: Record<string, any>
}): Promise<AssistantReplyPayload> {
  const { data } = await apiClient.post<Partial<AssistantReplyPayload>>('/assistant/chat', payload)
  const text = data.response ?? data.reply ?? ''
  return {
    response: text,
    reply: text,
    provider: (data.provider === 'gemini' ? 'gemini' : 'offline_fallback'),
    model: data.model,
    used_fallback: data.used_fallback,
    fallback_reason: data.fallback_reason ?? data.provider_status?.last_error ?? null,
    conversation_id: data.conversation_id ?? null,
    sources: Array.isArray(data.sources) ? data.sources : [],
    latency_ms: typeof data.latency_ms === 'number' ? data.latency_ms : 0,
    provider_status: data.provider_status,
  }
}

export async function getAssistantProviderStatusApi() {
  const { data } = await apiClient.get('/assistant/provider/status')
  return data as NonNullable<AssistantReplyPayload['provider_status']>
}

export async function getAssistantConversationApi(id: string) {
  const { data } = await apiClient.get(`/assistant/conversations/${id}`)
  return data as {
    id: string
    title: string
    created_at?: string | null
    updated_at?: string | null
    messages: Array<{ id: number; sender: 'user' | 'assistant' | 'system'; content: string; created_at?: string | null }>
  }
}

export async function listAssistantConversationsApi(): Promise<ConversationSession[]> {
  const { data } = await apiClient.get<ConversationSession[]>('/assistant/conversations')
  return data
}

export async function createAssistantConversationApi(): Promise<ConversationSession> {
  const { data } = await apiClient.post<ConversationSession>('/assistant/conversations')
  return data
}

export async function deleteAssistantConversationApi(id: string): Promise<{ status: string; success?: boolean }> {
  const { data } = await apiClient.delete<{ status: string; success?: boolean }>(`/assistant/conversations/${id}`)
  return data
}
