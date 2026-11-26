import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  Search,
  LayoutDashboard,
  Radio,
  ShieldAlert,
  BrainCircuit,
  FileText,
  Camera,
  PlaySquare,
  FileCode2,
  Settings,
  Network,
  ShieldCheck,
  Bot,
  User as UserIcon,
  ArrowRight,
} from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { useAuthStore } from '@/stores/authStore'
import { getLabAvailabilityApi } from '@/services/api/system'
import { cn } from '@/utils/cn'

interface CommandPaletteProps {
  isOpen: boolean
  onClose: () => void
}

interface CommandItem {
  id: string
  title: string
  subtitle: string
  category: 'Modules' | 'Developer Tools'
  icon: React.ComponentType<{ className?: string }>
  action: () => void
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({ isOpen, onClose }) => {
  const navigate = useNavigate()
  const { user, token } = useAuthStore()
  const [query, setQuery] = useState('')
  const [selectedIndex, setSelectedIndex] = useState(0)

  const role = (user?.role || 'viewer').toLowerCase()
  const isRoleEligible = role === 'admin' || role === 'analyst'

  const { data: labAvailability } = useQuery({
    queryKey: ['lab-availability'],
    queryFn: getLabAvailabilityApi,
    enabled: Boolean(token && isRoleEligible),
    staleTime: 10000,
  })
  const showLab = Boolean(isRoleEligible && labAvailability?.authorized)

  const commands: CommandItem[] = [
    {
      id: 'overview',
      title: 'Overview',
      subtitle: 'Network summary, attack charts & system vitals',
      category: 'Modules',
      icon: LayoutDashboard,
      action: () => navigate('/app'),
    },
    {
      id: 'network',
      title: 'Network',
      subtitle: 'Connected IoT hardware, remote nodes & visual map',
      category: 'Modules',
      icon: Network,
      action: () => navigate('/app/network'),
    },
    {
      id: 'monitoring',
      title: 'Live Monitoring',
      subtitle: 'Start or stop packet capture & inspect live flow telemetry',
      category: 'Modules',
      icon: Radio,
      action: () => navigate('/app/monitoring'),
    },
    {
      id: 'incidents',
      title: 'Threats & Incidents',
      subtitle: 'Plain-English breakdowns, TreeSHAP drivers & AI findings',
      category: 'Modules',
      icon: ShieldAlert,
      action: () => navigate('/app/incidents'),
    },
    {
      id: 'response',
      title: 'Response Center',
      subtitle: 'Human containment review, host rules & rollback',
      category: 'Modules',
      icon: ShieldCheck,
      action: () => navigate('/app/response'),
    },
    {
      id: 'ai',
      title: 'AI Intelligence',
      subtitle: 'Six agents, Two-Stage XGBoost & Threat Knowledge Base',
      category: 'Modules',
      icon: BrainCircuit,
      action: () => navigate('/app/ai'),
    },
    {
      id: 'reports',
      title: 'Reports & History',
      subtitle: 'PDF compliance reports, incident search & audit trail',
      category: 'Modules',
      icon: FileText,
      action: () => navigate('/app/reports'),
    },
    {
      id: 'assistant',
      title: 'AI Security Assistant',
      subtitle: 'Conversational Q&A over threats and recommendations',
      category: 'Modules',
      icon: Bot,
      action: () => navigate('/app/assistant'),
    },
    {
      id: 'settings',
      title: 'Settings',
      subtitle: 'Themes, thresholds & admin Developer Tools access',
      category: 'Modules',
      icon: Settings,
      action: () => navigate('/app/settings'),
    },
    {
      id: 'profile',
      title: 'Profile',
      subtitle: 'Operator identity & password updates',
      category: 'Modules',
      icon: UserIcon,
      action: () => navigate('/app/profile'),
    },
    ...(showLab
      ? [
          {
            id: 'lab',
            title: 'Virtual Camera Lab',
            subtitle: 'Single-camera HTTP sandbox & allowlisted terminal',
            category: 'Developer Tools' as const,
            icon: Camera,
            action: () => navigate('/app/lab'),
          },
          {
            id: 'replay',
            title: 'Dataset Replay',
            subtitle: 'Run labeled CICIoT2023 verification playback',
            category: 'Developer Tools' as const,
            icon: PlaySquare,
            action: () => navigate('/app/replay'),
          },
          {
            id: 'pcap',
            title: 'PCAP Analyzer',
            subtitle: 'Inspect offline .pcap and .pcapng packet files',
            category: 'Developer Tools' as const,
            icon: FileCode2,
            action: () => navigate('/app/pcap'),
          },
        ]
      : []),
  ]

  const filtered = commands.filter(
    (c) =>
      c.title.toLowerCase().includes(query.toLowerCase()) ||
      c.subtitle.toLowerCase().includes(query.toLowerCase())
  )

  useEffect(() => {
    setSelectedIndex(0)
  }, [query, isOpen])

  useEffect(() => {
    if (!isOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setSelectedIndex((prev) => (filtered.length > 0 ? (prev + 1) % filtered.length : 0))
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        setSelectedIndex((prev) =>
          filtered.length > 0 ? (prev - 1 + filtered.length) % filtered.length : 0
        )
      } else if (e.key === 'Enter' && filtered[selectedIndex]) {
        e.preventDefault()
        filtered[selectedIndex].action()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isOpen, filtered, selectedIndex, onClose])

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Quick Navigation" size="md">
      <div className="space-y-4">
        <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-canvas-secondary border border-border-subtle">
          <Search className="w-4 h-4 text-text-muted shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type a page or tool name..."
            autoFocus
            className="w-full bg-transparent text-sm text-text-primary placeholder:text-text-muted focus:outline-none"
          />
        </div>

        <div className="max-h-80 overflow-y-auto space-y-1.5 pr-1">
          {filtered.length === 0 ? (
            <p className="text-sm text-text-secondary text-center py-8">
              No matching pages found.
            </p>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon
              const active = idx === selectedIndex
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    item.action()
                    onClose()
                  }}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  className={cn(
                    'w-full flex items-center justify-between gap-3 p-3 rounded-2xl text-left transition-colors',
                    active
                      ? 'bg-prism-violet/12 text-text-primary border border-prism-violet/30'
                      : 'hover:bg-canvas-secondary border border-transparent'
                  )}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-canvas-secondary border border-border-subtle flex items-center justify-center text-violet-intelligence shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-display text-sm font-bold text-text-primary truncate">
                        {item.title}
                      </p>
                      <p className="text-xs text-text-secondary truncate">{item.subtitle}</p>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-text-muted shrink-0" />
                </button>
              )
            })
          )}
        </div>
      </div>
    </Modal>
  )
}
