import React, { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bot, Plus, Send, Trash2, Sparkles } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import {
  askAssistantApi,
  createAssistantConversationApi,
  deleteAssistantConversationApi,
  getAssistantConversationApi,
  getAssistantProviderStatusApi,
  listAssistantConversationsApi,
} from '@/services/api/assistant'
import { cn } from '@/utils/cn'

export const AssistantPage: React.FC = () => {
  const queryClient = useQueryClient()
  const [selectedConvId, setSelectedConvId] = useState<string | null>(null)
  const [input, setInput] = useState('')
  const [localMessages, setLocalMessages] = useState<Array<{ sender: string; content: string }>>([])

  const { data: provider } = useQuery({
    queryKey: ['assistant-provider'],
    queryFn: getAssistantProviderStatusApi,
  })

  const { data: conversations = [] } = useQuery({
    queryKey: ['assistant-conversations'],
    queryFn: listAssistantConversationsApi,
  })

  const { data: activeConv } = useQuery({
    queryKey: ['assistant-conversation', selectedConvId],
    queryFn: () => getAssistantConversationApi(selectedConvId!),
    enabled: Boolean(selectedConvId),
  })

  const createConvMutation = useMutation({
    mutationFn: createAssistantConversationApi,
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
        setSelectedConvId(null)
        setLocalMessages([])
      }
      queryClient.invalidateQueries({ queryKey: ['assistant-conversations'] })
    },
  })

  const askMutation = useMutation({
    mutationFn: (msg: string) =>
      askAssistantApi({ message: msg, conversation_id: selectedConvId || undefined }),
    onSuccess: (res) => {
      if (res.conversation_id) setSelectedConvId(res.conversation_id)
      setLocalMessages((prev) => [...prev, { sender: 'assistant', content: res.response }])
      queryClient.invalidateQueries({ queryKey: ['assistant-conversations'] })
      if (res.conversation_id) {
        queryClient.invalidateQueries({ queryKey: ['assistant-conversation', res.conversation_id] })
      }
    },
  })

  const isGeminiReady =
    provider?.provider === 'google_gemini' && provider?.status === 'ready' && !provider?.last_error

  const renderedMessages =
    selectedConvId && activeConv?.messages?.length ? activeConv.messages : localMessages

  const submitPrompt = (text: string) => {
    const clean = text.trim()
    if (!clean || askMutation.isPending) return
    setLocalMessages((prev) => [...prev, { sender: 'user', content: clean }])
    setInput('')
    askMutation.mutate(clean)
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <Card className="lg:col-span-4 xl:col-span-3">
        <CardHeader>
          <CardTitle>Conversations</CardTitle>
          <Button
            size="sm"
            variant="primary"
            onClick={() => createConvMutation.mutate()}
            leftIcon={<Plus className="w-3.5 h-3.5" />}
          >
            New
          </Button>
        </CardHeader>
        <CardContent className="p-4 space-y-2 max-h-[580px] overflow-y-auto">
          {conversations.length === 0 ? (
            <p className="text-xs text-text-secondary text-center py-6">
              Start a conversation to ask about incidents, SHAP features, or device hardening.
            </p>
          ) : (
            conversations.map((c) => (
              <div
                key={c.id}
                className={cn(
                  'p-3 rounded-2xl border flex items-center justify-between gap-2 cursor-pointer transition-colors',
                  selectedConvId === c.id
                    ? 'bg-prism-violet/10 border-prism-violet'
                    : 'bg-canvas-secondary/60 border-border-subtle hover:bg-canvas-secondary'
                )}
                onClick={() => {
                  setLocalMessages([])
                  setSelectedConvId(c.id)
                }}
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-text-primary truncate">{c.title}</p>
                  <p className="text-[11px] text-text-muted">{c.message_count} messages</p>
                </div>
                <button
                  type="button"
                  aria-label="Delete conversation"
                  onClick={(e) => {
                    e.stopPropagation()
                    deleteConvMutation.mutate(c.id)
                  }}
                  className="p-1.5 rounded-lg text-text-muted hover:text-crimson-threat"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Card className="lg:col-span-8 xl:col-span-9 flex flex-col min-h-[580px]">
        <CardHeader className="flex-wrap">
          <div className="flex items-center gap-2.5">
            <Bot className="w-5 h-5 text-violet-intelligence" />
            <CardTitle>KRONOS Security Intelligence Assistant</CardTitle>
          </div>

          <div className="flex items-center gap-2">
            <Badge variant={isGeminiReady ? 'emerald' : 'warning'}>
              {isGeminiReady ? `Gemini (${provider?.model})` : 'Offline SOC Fallback'}
            </Badge>
          </div>
        </CardHeader>

        {provider?.last_error && (
          <div className="mx-5 mt-4 p-3 rounded-2xl bg-prism-peach/18 border border-prism-peach/45 text-xs text-amber-warning">
            Provider Note: {provider.last_error} — Answers use verified local KRONOS incident and MITRE knowledge.
          </div>
        )}

        <CardContent className="flex-1 flex flex-col justify-between gap-4">
          <div className="flex-1 overflow-y-auto space-y-3 py-2 max-h-[400px]">
            {renderedMessages.length === 0 ? (
              <div className="p-8 text-center space-y-4">
                <Sparkles className="w-8 h-8 text-violet-intelligence mx-auto" />
                <p className="font-display text-base font-bold text-text-primary">
                  Ask anything about your network security state
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  {[
                    'Summarize all recent threats clearly',
                    'Explain TreeSHAP and how Two-Stage XGBoost works',
                    'What steps should I take after a SYN Flood alert?',
                  ].map((sample) => (
                    <button
                      key={sample}
                      type="button"
                      onClick={() => submitPrompt(sample)}
                      className="px-3.5 py-2 rounded-2xl bg-canvas-secondary hover:bg-canvas-elevated border border-border-subtle text-xs font-medium text-text-primary transition-colors"
                    >
                      {sample}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              renderedMessages.map((m, idx) => (
                <div
                  key={idx}
                  className={cn(
                    'p-4 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap',
                    m.sender === 'user'
                      ? 'ml-auto max-w-xl kronos-btn-primary text-white'
                      : 'mr-auto max-w-2xl bg-canvas-secondary border border-border-subtle text-text-primary'
                  )}
                >
                  {m.content}
                </div>
              ))
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault()
              submitPrompt(input)
            }}
            className="flex gap-2.5 pt-3 border-t border-border-subtle"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about detected threats, MITRE IDs, or remediation..."
              className="flex-1 px-4 py-3 rounded-2xl bg-canvas-secondary border border-border-subtle text-sm text-text-primary focus:outline-none focus:border-prism-violet"
            />
            <Button
              type="submit"
              variant="primary"
              size="lg"
              isLoading={askMutation.isPending}
              rightIcon={<Send className="w-4 h-4" />}
            >
              Send
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
export default AssistantPage
