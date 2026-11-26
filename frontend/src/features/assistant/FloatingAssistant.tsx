import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Bot, Send, X, Maximize2, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { askAssistantApi, getAssistantProviderStatusApi } from '@/services/api/assistant'
import { PrismIntelligenceOrb } from '@/assets/brand/PrismArtwork'

interface QuickMsg {
  sender: 'user' | 'assistant'
  content: string
  providerLabel?: string
}

export const FloatingAssistant: React.FC = () => {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [input, setInput] = useState('')
  const [conversationId, setConversationId] = useState<string | undefined>(undefined)
  const [messages, setMessages] = useState<QuickMsg[]>([])

  const { data: providerStatus } = useQuery({
    queryKey: ['assistant-provider'],
    queryFn: getAssistantProviderStatusApi,
    enabled: open,
    staleTime: 30000,
  })

  const askMutation = useMutation({
    mutationFn: (text: string) =>
      askAssistantApi({ message: text, conversation_id: conversationId }),
    onSuccess: (res) => {
      if (res.conversation_id) setConversationId(res.conversation_id)
      const label =
        res.provider === 'gemini' && !res.used_fallback ? 'Google Gemini Live' : 'Offline SOC Assistant'
      setMessages((prev) => [
        ...prev,
        { sender: 'assistant', content: res.response || 'No response text received.', providerLabel: label },
      ])
    },
    onError: () => {
      setMessages((prev) => [
        ...prev,
        { sender: 'assistant', content: 'Unable to reach assistant endpoint right now.' },
      ])
    },
  })

  const sendMessage = (text: string) => {
    const clean = text.trim()
    if (!clean || askMutation.isPending) return
    setMessages((prev) => [...prev, { sender: 'user', content: clean }])
    setInput('')
    askMutation.mutate(clean)
  }

  const isGeminiReady =
    providerStatus?.provider === 'google_gemini' &&
    providerStatus?.status === 'ready' &&
    !providerStatus?.last_error

  return (
    <div className="fixed bottom-4 right-4 sm:bottom-5 sm:right-6 z-40">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open KRONOS AI Security Assistant"
          className="group flex items-center gap-2 sm:gap-2.5 p-2 sm:pl-2.5 sm:pr-4 sm:py-2 rounded-full kronos-btn-primary text-white shadow-prism-float hover:brightness-110 transition-all"
        >
          <PrismIntelligenceOrb size={28} />
          <span className="hidden sm:inline font-display text-xs sm:text-sm font-bold">
            Ask KRONOS AI
          </span>
        </button>
      ) : (
        <div className="w-[calc(100vw-2rem)] sm:w-[390px] rounded-[24px] bg-canvas-primary border border-border-subtle shadow-prism-float overflow-hidden flex flex-col max-h-[540px]">
          <div className="p-4 prism-banner-violet text-white flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <Bot className="w-5 h-5 shrink-0" />
              <div className="min-w-0">
                <p className="font-display text-sm font-extrabold truncate">KRONOS AI Assistant</p>
                <p className="text-[11px] text-white/85 truncate">
                  {providerStatus
                    ? isGeminiReady
                      ? 'Google Gemini Live'
                      : 'Offline SOC Engine'
                    : 'Explaining threats simply'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setOpen(false)
                  navigate('/app/assistant')
                }}
                aria-label="Open full assistant workspace"
                className="p-1.5 rounded-lg hover:bg-white/15"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close assistant"
                className="p-1.5 rounded-lg hover:bg-white/15"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3 min-h-[220px]">
            {messages.length === 0 ? (
              <div className="space-y-3 text-xs text-text-secondary">
                <div className="flex items-center gap-2 text-violet-intelligence font-semibold">
                  <Sparkles className="w-4 h-4" />
                  <span>Try asking a quick question:</span>
                </div>
                {[
                  'Summarize recent detected incidents',
                  'What does DDoS SYN Flood mean for my camera?',
                  'How does KRONOS decide mitigation actions?',
                ].map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => sendMessage(q)}
                    className="w-full text-left p-2.5 rounded-xl bg-canvas-secondary hover:bg-canvas-elevated border border-border-subtle text-text-primary transition-colors"
                  >
                    {q}
                  </button>
                ))}
              </div>
            ) : (
              messages.map((m, idx) => (
                <div
                  key={idx}
                  className={
                    m.sender === 'user'
                      ? 'ml-8 p-3 rounded-2xl bg-prism-violet text-white text-xs sm:text-sm'
                      : 'mr-6 p-3 rounded-2xl bg-canvas-secondary border border-border-subtle text-text-primary text-xs sm:text-sm space-y-1'
                  }
                >
                  {m.providerLabel && (
                    <Badge variant="default" className="text-[10px] mb-1">
                      {m.providerLabel}
                    </Badge>
                  )}
                  <p className="whitespace-pre-wrap leading-relaxed">{m.content}</p>
                </div>
              ))
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault()
              sendMessage(input)
            }}
            className="p-3 border-t border-border-subtle flex items-center gap-2 bg-canvas-primary"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about an alert or device..."
              className="flex-1 px-3 py-2 rounded-xl bg-canvas-secondary border border-border-subtle text-xs sm:text-sm text-text-primary focus:outline-none focus:border-prism-violet"
            />
            <Button
              type="submit"
              size="sm"
              variant="primary"
              isLoading={askMutation.isPending}
              aria-label="Send question"
            >
              <Send className="w-3.5 h-3.5" />
            </Button>
          </form>
        </div>
      )}
    </div>
  )
}
