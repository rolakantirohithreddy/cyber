import React, { useEffect, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Bot,
  Send,
  Plus,
  Trash2,
  AlertTriangle,
  Sparkles,
  RefreshCw,
} from 'lucide-react'
import {
  askAssistantApi,
  createAssistantConversationApi,
  deleteAssistantConversationApi,
  getAssistantConversationApi,
  getAssistantProviderStatusApi,
  listAssistantConversationsApi,
} from '@/services/api/assistant'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'

const QUICK_PROMPTS = [
  'Summarize recent high-risk attacks and mitigation status.',
  'Why was the last incident classified as an attack?',
  'Explain how TreeSHAP feature contributions work.',
  'Is the default gateway protected against firewall isolation?',
]

export const AssistantPage: React.FC = () => {
  const queryClient = useQueryClient()
  const [selectedConvId, setSelectedConvId] = useState<string | undefined>(undefined)
  const [inputValue, setInputValue] = useState('')
  const [localMessages, setLocalMessages] = useState<
    Array<{ id: string; sender: 'user' | 'assistant'; content: string; provider?: string; sources?: string[] }>
  >([])
  const [sending, setSending] = useState(false)
  const [lastError, setLastError] = useState<string | null>(null)

  const { data: providerStatus } = useQuery({
    queryKey: ['assistant-provider-status'],
    queryFn: getAssistantProviderStatusApi,
    refetchInterval: 15000,
  })

  const { data: conversations = [] } = useQuery({
    queryKey: ['assistant-conversations'],
    queryFn: listAssistantConversationsApi,
  })

  const { data: activeConvData } = useQuery({
    queryKey: ['assistant-conversation', selectedConvId],
    queryFn: () => getAssistantConversationApi(selectedConvId!),
    enabled: Boolean(selectedConvId),
  })

  useEffect(() => {
    if (activeConvData?.messages) {
      setLocalMessages(
        activeConvData.messages.map((m) => ({
          id: String(m.id),
          sender: m.sender === 'user' ? 'user' : 'assistant',
          content: m.content,
        }))
      )
    }
  }, [activeConvData])

  const createConvMutation = useMutation({
    mutationFn: () => createAssistantConversationApi(),
    onSuccess: (conv) => {
      setSelectedConvId(conv.id)
      setLocalMessages([])
      queryClient.invalidateQueries({ queryKey: ['assistant-conversations'] })
    },
  })

  const deleteConvMutation = useMutation({
    mutationFn: (id: string) => deleteAssistantConversationApi(id),
    onSuccess: (_, id) => {
      if (selectedConvId === id) {
        setSelectedConvId(undefined)
        setLocalMessages([])
      }
      queryClient.invalidateQueries({ queryKey: ['assistant-conversations'] })
    },
  })

  const sendMessage = async (textOverride?: string) => {
    const trimmed = (textOverride ?? inputValue).trim()
    if (!trimmed || sending) return
    if (!textOverride) setInputValue('')
    setLastError(null)
    setSending(true)

    setLocalMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, sender: 'user', content: trimmed },
    ])

    try {
      const res = await askAssistantApi({
        message: trimmed,
        conversation_id: selectedConvId,
        history: localMessages.slice(-8).map((m) => ({
          role: m.sender === 'user' ? 'user' : 'model',
          content: m.content,
        })),
        context: { current_page: '/app/assistant' },
      })

      if (res.conversation_id && res.conversation_id !== selectedConvId) {
        setSelectedConvId(res.conversation_id)
        queryClient.invalidateQueries({ queryKey: ['assistant-conversations'] })
      }

      setLocalMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          sender: 'assistant',
          content: res.response || res.reply,
          provider: res.provider,
          sources: res.sources,
        },
      ])
    } catch (err: any) {
      const msg = err?.response?.data?.detail || err?.message || 'Failed to contact assistant API.'
      setLastError(msg)
    } finally {
      setSending(false)
    }
  }

  const usingGemini = providerStatus?.provider === 'google_gemini' && !providerStatus?.last_error

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs uppercase tracking-widest text-aurora-cyan">
              AI Intelligence
            </span>
            <span className="text-text-tertiary">/</span>
            <span className="text-xs text-text-secondary">SOC Co-Pilot Workspace</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-text-primary font-display flex items-center gap-3 mt-1">
            <Bot className="w-6 h-6 text-aurora-violet" />
            KRONOS AI SOC Assistant
          </h1>
          <p className="text-sm text-text-secondary mt-1">
            Grounded cybersecurity investigation assistant backed by SQLite incident telemetry and MITRE ATT&amp;CK intelligence
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant={usingGemini ? 'success' : 'warning'} className="font-mono text-xs">
            {usingGemini
              ? `Gemini (${providerStatus?.model})`
              : 'Offline Grounded Engine'}
          </Badge>
          <Button
            size="sm"
            variant="primary"
            onClick={() => createConvMutation.mutate()}
            icon={<Plus className="w-3.5 h-3.5" />}
          >
            New Session
          </Button>
        </div>
      </div>

      {providerStatus?.last_error && (
        <Card className="p-3 border border-aurora-amber/40 bg-aurora-amber/10 text-xs text-aurora-amber flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{providerStatus.last_error}</span>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Session Sidebar */}
        <Card className="lg:col-span-4 p-4 space-y-3 h-[560px] flex flex-col">
          <h2 className="text-xs font-mono uppercase tracking-wider text-text-secondary">
            Saved Consultations ({conversations.length})
          </h2>
          <div className="flex-1 overflow-y-auto space-y-2">
            {conversations.length === 0 ? (
              <p className="text-xs text-text-tertiary font-mono py-4 text-center">
                Start a prompt to create a saved session.
              </p>
            ) : (
              conversations.map((conv) => (
                <div
                  key={conv.id}
                  className={`p-2.5 rounded-lg border text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                    selectedConvId === conv.id
                      ? 'bg-aurora-cyan/10 border-aurora-cyan/40 text-text-primary'
                      : 'bg-canvas-elevated border-border-subtle text-text-secondary hover:text-text-primary'
                  }`}
                  onClick={() => setSelectedConvId(conv.id)}
                >
                  <span className="truncate font-medium">{conv.title || 'SOC Session'}</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      deleteConvMutation.mutate(conv.id)
                    }}
                    className="p-1 rounded hover:bg-canvas-hover text-text-tertiary hover:text-crimson-threat"
                    title="Delete session"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </Card>

        {/* Conversation Window */}
        <Card className="lg:col-span-8 p-4 h-[560px] flex flex-col">
          <div className="flex-1 overflow-y-auto space-y-3 pr-1">
            {localMessages.length === 0 ? (
              <div className="py-10 text-center space-y-4">
                <p className="text-xs text-text-secondary">
                  Ask KRONOS about specific incidents, attacker IPs, firewall containment, or MITRE ATT&amp;CK mappings.
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  {QUICK_PROMPTS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => sendMessage(q)}
                      className="px-3 py-1.5 rounded-lg bg-canvas-elevated hover:bg-canvas-hover border border-border-subtle text-xs text-text-secondary hover:text-text-primary"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              localMessages.map((m) => (
                <div key={m.id} className={`flex flex-col ${m.sender === 'user' ? 'items-end' : 'items-start'}`}>
                  <div
                    className={`p-3 rounded-xl max-w-[85%] text-xs leading-relaxed whitespace-pre-wrap ${
                      m.sender === 'user'
                        ? 'bg-aurora-cyan text-white'
                        : 'bg-canvas-elevated border border-border-subtle text-text-primary'
                    }`}
                  >
                    {m.content}
                    {m.sources && m.sources.length > 0 && (
                      <div className="mt-2 pt-2 border-t border-border-subtle flex flex-wrap gap-1">
                        {m.sources.map((s) => (
                          <span key={s} className="px-1.5 py-0.5 rounded bg-canvas-primary border border-border-subtle font-mono text-[10px] text-aurora-cyan">
                            {s}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}

            {sending && (
              <div className="flex items-center gap-2 text-xs font-mono text-text-secondary">
                <Sparkles className="w-4 h-4 text-aurora-cyan animate-spin" />
                <span>Generating grounded analysis...</span>
              </div>
            )}

            {lastError && (
              <div className="p-3 rounded-lg bg-crimson-threat/10 border border-crimson-threat/30 text-xs text-crimson-threat flex items-center justify-between gap-2">
                <span>{lastError}</span>
                <Button size="sm" variant="outline" icon={<RefreshCw className="w-3 h-3" />} onClick={() => sendMessage()}>
                  Retry
                </Button>
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault()
              sendMessage()
            }}
            className="pt-3 mt-3 border-t border-border-subtle flex items-center gap-2"
          >
            <input
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="Ask about an incident ID, IP address, TreeSHAP feature, or MITRE technique..."
              disabled={sending}
              className="flex-1 bg-canvas-primary border border-border-default rounded-xl px-3.5 py-2 text-xs text-text-primary placeholder-text-tertiary focus:outline-none focus:border-aurora-cyan"
            />
            <Button type="submit" variant="primary" size="sm" disabled={!inputValue.trim() || sending}>
              <Send className="w-3.5 h-3.5" />
            </Button>
          </form>
        </Card>
      </div>
    </div>
  )
}

export default AssistantPage
