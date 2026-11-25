import React, { useState, useRef, useEffect } from 'react'
import { Link } from 'react-router-dom'
import {
  Bot,
  X,
  Send,
  Sparkles,
  RotateCcw,
  ExternalLink,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react'
import {
  askAssistantApi,
  getAssistantProviderStatusApi,
  type AssistantReplyPayload,
} from '@/services/api/assistant'
import type { ChatMessage } from '@/services/api/types'
import { Button } from '@/components/ui/Button'
import { cn } from '@/utils/cn'

const SUGGESTED_PROMPTS = [
  'Why was the last incident classified as an attack?',
  'Explain how TreeSHAP feature contributions work.',
  'What mitigation command was dispatched to the firewall?',
  'Is the default gateway protected against isolation?',
  'Summarize the active threat posture across IoT devices.',
]

export const FloatingAssistant: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false)
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      sender: 'assistant',
      content:
        'Greetings, Analyst. I am the KRONOS AI SOC Co-Pilot. I inspect live database telemetry, two-stage XGBoost predictions, TreeSHAP feature explanations, and MITRE ATT&CK intelligence. How can I assist your investigation?',
      timestamp: new Date().toISOString(),
      provider: 'offline_fallback',
    },
  ])
  const [inputValue, setInputValue] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [conversationId, setConversationId] = useState<string | undefined>(undefined)
  const [providerStatus, setProviderStatus] = useState<AssistantReplyPayload['provider_status'] | null>(null)
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null)

  const messagesEndRef = useRef<HTMLDivElement>(null)

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  useEffect(() => {
    if (isOpen) {
      scrollToBottom()
      getAssistantProviderStatusApi()
        .then(setProviderStatus)
        .catch(() => {})
    }
  }, [isOpen])

  useEffect(() => {
    if (isOpen) {
      scrollToBottom()
    }
  }, [messages, isOpen])

  const handleSendMessage = async (textToSend?: string) => {
    const text = textToSend ?? inputValue
    if (!text.trim() || isLoading) return

    const trimmed = text.trim()
    setLastFailedPrompt(null)

    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      sender: 'user',
      content: trimmed,
      timestamp: new Date().toISOString(),
    }

    setMessages((prev) => [...prev, userMessage])
    if (!textToSend) setInputValue('')
    setIsLoading(true)

    try {
      const historyPayload = messages.map((m) => ({
        role: m.sender === 'user' ? 'user' : 'model',
        content: m.content,
      }))

      const response = await askAssistantApi({
        message: trimmed,
        conversation_id: conversationId,
        history: historyPayload,
        context: {
          current_page: window.location.pathname,
        },
      })

      if (response.conversation_id) {
        setConversationId(response.conversation_id)
      }
      if (response.provider_status) {
        setProviderStatus(response.provider_status)
      }

      const botMessage: ChatMessage = {
        id: `bot-${Date.now()}`,
        sender: 'assistant',
        content: response.response || response.reply || 'No response text returned.',
        timestamp: new Date().toISOString(),
        provider: response.provider,
        sources: response.sources,
      }

      setMessages((prev) => [...prev, botMessage])
    } catch (err: any) {
      setLastFailedPrompt(trimmed)
      const detail = err?.response?.data?.detail || err?.message || 'Backend assistant endpoint is unreachable.'
      const errorMessage: ChatMessage = {
        id: `error-${Date.now()}`,
        sender: 'assistant',
        content: `Error querying assistant: ${detail}`,
        timestamp: new Date().toISOString(),
        provider: 'offline_fallback',
      }
      setMessages((prev) => [...prev, errorMessage])
    } finally {
      setIsLoading(false)
    }
  }

  const handleClearHistory = () => {
    setLastFailedPrompt(null)
    setMessages([
      {
        id: 'welcome-reset',
        sender: 'assistant',
        content: 'Conversation history cleared. Context reset to live SOC telemetry.',
        timestamp: new Date().toISOString(),
        provider: providerStatus?.provider === 'google_gemini' ? 'gemini' : 'offline_fallback',
      },
    ])
    setConversationId(undefined)
  }

  const usingGemini = providerStatus?.provider === 'google_gemini' && !providerStatus?.last_error

  return (
    <>
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="fixed bottom-6 right-6 z-40 p-3.5 rounded-full bg-gradient-to-tr from-aurora-cyan to-aurora-violet text-white shadow-lg shadow-cyan-950/30 hover:scale-105 active:scale-95 transition-all flex items-center justify-center group"
          title="Open KRONOS AI SOC Co-Pilot"
          aria-label="Open KRONOS AI SOC Co-Pilot"
        >
          <div className="relative">
            <Bot className="w-6 h-6" />
            <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-canvas-primary animate-pulse" />
          </div>
        </button>
      )}

      {isOpen && (
        <div className="fixed bottom-6 right-6 z-50 w-[420px] max-w-[calc(100vw-2rem)] h-[620px] max-h-[calc(100vh-4rem)] bg-canvas-secondary border border-border-default rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-in fade-in slide-in-from-bottom-5 duration-200">
          {/* Header */}
          <div className="bg-canvas-elevated px-4 py-3 border-b border-border-subtle flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-aurora-violet/15 border border-aurora-violet/40 flex items-center justify-center shrink-0">
                <Bot className="w-4 h-4 text-aurora-violet" />
              </div>
              <div className="min-w-0">
                <h3 className="font-bold text-text-primary text-xs font-display flex items-center gap-1.5">
                  KRONOS AI SOC Co-Pilot
                </h3>
                <span
                  className={cn(
                    'font-mono text-[10px] flex items-center gap-1 truncate',
                    usingGemini ? 'text-status-safe' : 'text-aurora-amber'
                  )}
                  title={providerStatus?.last_error || undefined}
                >
                  <span className={cn('w-1.5 h-1.5 rounded-full', usingGemini ? 'bg-status-safe' : 'bg-aurora-amber')} />
                  {usingGemini
                    ? `Gemini (${providerStatus?.model || 'flash'})`
                    : 'Offline Grounded Engine'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <Link
                to="/app/assistant"
                onClick={() => setIsOpen(false)}
                className="p-1.5 rounded text-text-tertiary hover:text-text-primary hover:bg-canvas-hover transition-colors"
                title="Open full AI Assistant workspace"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
              <button
                type="button"
                onClick={handleClearHistory}
                className="p-1.5 rounded text-text-tertiary hover:text-text-primary hover:bg-canvas-hover transition-colors"
                title="Clear conversation"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1.5 rounded text-text-tertiary hover:text-text-primary hover:bg-canvas-hover transition-colors"
                title="Close Co-Pilot"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {providerStatus?.last_error && (
            <div className="px-3 py-1.5 bg-aurora-amber/10 border-b border-aurora-amber/30 text-[11px] text-aurora-amber flex items-start gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span className="leading-snug">{providerStatus.last_error}</span>
            </div>
          )}

          {/* Messages Scroll Area */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3 font-sans text-xs select-text">
            {messages.map((m) => {
              const isUser = m.sender === 'user'

              return (
                <div
                  key={m.id}
                  className={cn('flex flex-col', isUser ? 'items-end' : 'items-start')}
                >
                  <div
                    className={cn(
                      'p-3 rounded-2xl max-w-[88%] leading-relaxed shadow-sm',
                      isUser
                        ? 'bg-aurora-cyan text-white rounded-br-none'
                        : 'bg-canvas-elevated border border-border-subtle text-text-primary rounded-bl-none'
                    )}
                  >
                    <div className="whitespace-pre-wrap">{m.content}</div>

                    {m.sources && m.sources.length > 0 && (
                      <div className="mt-2 pt-2 border-t border-border-subtle flex flex-wrap gap-1">
                        <span className="text-[10px] text-text-tertiary font-mono">Sources:</span>
                        {m.sources.map((src, i) => (
                          <span
                            key={i}
                            className="px-1.5 py-0.5 rounded bg-canvas-secondary text-[10px] font-mono text-aurora-cyan border border-border-subtle"
                          >
                            {src}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 mt-1 px-1 font-mono text-[10px] text-text-tertiary">
                    <span>{new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                    {!isUser && m.provider && (
                      <>
                        <span>•</span>
                        <span className={m.provider === 'gemini' ? 'text-status-safe' : 'text-aurora-violet'}>
                          {m.provider === 'gemini' ? 'Google Gemini' : 'Offline RAG'}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              )
            })}

            {isLoading && (
              <div className="flex items-center gap-2 text-text-secondary font-mono text-xs py-2">
                <Sparkles className="w-4 h-4 text-aurora-cyan animate-spin" />
                <span>Synthesizing grounded response...</span>
              </div>
            )}

            {lastFailedPrompt && !isLoading && (
              <div className="flex justify-start">
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<RefreshCw className="w-3 h-3" />}
                  onClick={() => handleSendMessage(lastFailedPrompt)}
                >
                  Retry last prompt
                </Button>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Quick Suggestion Chips */}
          <div className="px-3 py-2 bg-canvas-elevated/60 border-t border-border-subtle overflow-x-auto flex items-center gap-1.5 no-scrollbar">
            {SUGGESTED_PROMPTS.map((prompt, i) => (
              <button
                key={i}
                type="button"
                onClick={() => handleSendMessage(prompt)}
                className="whitespace-nowrap px-2.5 py-1 rounded-full bg-canvas-elevated hover:bg-canvas-hover border border-border-subtle text-[11px] text-text-secondary transition-colors shrink-0"
              >
                {prompt}
              </button>
            ))}
          </div>

          {/* Input Box */}
          <form
            onSubmit={(e) => {
              e.preventDefault()
              handleSendMessage()
            }}
            className="p-3 bg-canvas-elevated border-t border-border-subtle flex items-center gap-2"
          >
            <input
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="Ask about threats, SHAP values, or firewall..."
              disabled={isLoading}
              className="flex-1 bg-canvas-primary border border-border-default rounded-xl px-3.5 py-2 text-xs text-text-primary placeholder-text-tertiary focus:outline-none focus:border-aurora-cyan transition-all font-sans"
            />
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={!inputValue.trim() || isLoading}
              className="rounded-xl px-3"
            >
              <Send className="w-3.5 h-3.5" />
            </Button>
          </form>
        </div>
      )}
    </>
  )
}
export default FloatingAssistant
