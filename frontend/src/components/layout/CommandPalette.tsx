import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  Search,
  LayoutDashboard,
  Radio,
  ShieldAlert,
  BrainCircuit,
  FileText,
  FlaskConical,
  PlaySquare,
  FileCode2,
  Presentation,
  Settings,
  Network,
  LifeBuoy,
  Bot,
  ArrowRight,
} from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { useAuthStore } from '@/stores/authStore'
import { getLabAvailabilityApi } from '@/services/api/system'

interface CommandPaletteProps {
  isOpen: boolean
  onClose: () => void
}

interface CommandItem {
  id: string
  title: string
  subtitle?: string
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
      id: 'cmd-overview',
      title: 'Overview',
      subtitle: 'Security summary, recent attacks, system vitals & alerts',
      category: 'Modules',
      icon: LayoutDashboard,
      action: () => navigate('/app'),
    },
    {
      id: 'cmd-network',
      title: 'Network',
      subtitle: 'Device inventory, topology map, and remote IoT pairing',
      category: 'Modules',
      icon: Network,
      action: () => navigate('/app/network'),
    },
    {
      id: 'cmd-monitoring',
      title: 'Live Monitoring',
      subtitle: 'Start or stop network interface observation and inspect live traffic',
      category: 'Modules',
      icon: Radio,
      action: () => navigate('/app/monitoring'),
    },
    {
      id: 'cmd-incidents',
      title: 'Threats & Incidents',
      subtitle: 'Investigate alerts, XGBoost predictions, and TreeSHAP explanations',
      category: 'Modules',
      icon: ShieldAlert,
      action: () => navigate('/app/incidents'),
    },
    {
      id: 'cmd-response',
      title: 'Response Center',
      subtitle: 'Approve containment actions, review status, and perform rollback',
      category: 'Modules',
      icon: LifeBuoy,
      action: () => navigate('/app/response'),
    },
    {
      id: 'cmd-ai',
      title: 'AI Intelligence',
      subtitle: 'Inspect the 6 agents, two-stage models, and threat knowledge base',
      category: 'Modules',
      icon: BrainCircuit,
      action: () => navigate('/app/ai'),
    },
    {
      id: 'cmd-assistant',
      title: 'AI Security Assistant',
      subtitle: 'Ask plain-English questions about incidents and recommendations',
      category: 'Modules',
      icon: Bot,
      action: () => navigate('/app/assistant'),
    },
    {
      id: 'cmd-reports',
      title: 'Reports & History',
      subtitle: 'Download PDF incident dossiers, mitigation history & audit logs',
      category: 'Modules',
      icon: FileText,
      action: () => navigate('/app/reports'),
    },
    {
      id: 'cmd-settings',
      title: 'Settings',
      subtitle: 'Themes, profile & password, alerts, and admin controls',
      category: 'Modules',
      icon: Settings,
      action: () => navigate('/app/settings'),
    },
    ...(showLab
      ? [
          {
            id: 'cmd-lab',
            title: 'Virtual IoT Lab',
            subtitle: 'Controlled loopback device & security test terminals',
            category: 'Developer Tools' as const,
            icon: FlaskConical,
            action: () => navigate('/app/lab'),
          },
          {
            id: 'cmd-replay',
            title: 'Dataset Replay',
            subtitle: 'Replay CICIoT2023 evaluation samples with confusion matrix',
            category: 'Developer Tools' as const,
            icon: PlaySquare,
            action: () => navigate('/app/replay'),
          },
          {
            id: 'cmd-pcap',
            title: 'PCAP Analyzer',
            subtitle: 'Upload and extract network flows from .pcap / .pcapng captures',
            category: 'Developer Tools' as const,
            icon: FileCode2,
            action: () => navigate('/app/pcap'),
          },
          {
            id: 'cmd-presentation',
            title: 'Demo Walkthrough',
            subtitle: 'Guided architecture demonstration mode',
            category: 'Developer Tools' as const,
            icon: Presentation,
            action: () => navigate('/app/presentation'),
          },
        ]
      : []),
  ]

  const filtered = commands.filter(
    (c) =>
      c.title.toLowerCase().includes(query.toLowerCase()) ||
      (c.subtitle && c.subtitle.toLowerCase().includes(query.toLowerCase()))
  )

  useEffect(() => {
    setSelectedIndex(0)
  }, [query, isOpen])

  useEffect(() => {
    if (!isOpen) {
      setQuery('')
      return
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setSelectedIndex((prev) => (filtered.length ? (prev + 1) % filtered.length : 0))
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        setSelectedIndex((prev) => (filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0))
      } else if (e.key === 'Enter' && filtered[selectedIndex]) {
        e.preventDefault()
        filtered[selectedIndex].action()
        onClose()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, filtered, selectedIndex, onClose])

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="lg" className="p-0 overflow-hidden bg-canvas-primary border-border-strong">
      <div className="flex items-center px-4 py-3 border-b border-border-subtle">
        <Search className="w-4 h-4 text-text-muted mr-3" />
        <input
          autoFocus
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search KRONOS modules or actions..."
          className="flex-1 bg-transparent text-sm text-text-primary placeholder:text-text-muted focus:outline-none"
        />
        <span className="text-[10px] font-mono text-text-muted px-2 py-0.5 rounded bg-canvas-secondary border border-border-subtle">
          ESC
        </span>
      </div>

      <div className="max-h-96 overflow-y-auto p-2 space-y-1">
        {filtered.length === 0 ? (
          <div className="py-12 text-center text-sm text-text-muted">No matching pages found.</div>
        ) : (
          filtered.map((item, idx) => {
            const Icon = item.icon
            const isSelected = idx === selectedIndex
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  item.action()
                  onClose()
                }}
                onMouseEnter={() => setSelectedIndex(idx)}
                className={`w-full text-left px-3 py-2.5 rounded-xl flex items-center gap-3 transition-colors ${
                  isSelected
                    ? 'bg-violet-intelligence/12 border border-violet-intelligence/30 text-text-primary'
                    : 'text-text-secondary hover:bg-canvas-secondary'
                }`}
              >
                <div className={`p-2 rounded-lg ${isSelected ? 'bg-violet-intelligence/20 text-violet-intelligence' : 'bg-canvas-secondary text-text-muted'}`}>
                  <Icon className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-text-primary truncate">{item.title}</p>
                  {item.subtitle && <p className="text-xs text-text-muted truncate">{item.subtitle}</p>}
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-canvas-secondary text-text-muted border border-border-subtle">
                  {item.category}
                </span>
                {isSelected && <ArrowRight className="w-3.5 h-3.5 text-violet-intelligence" />}
              </button>
            )
          })
        )}
      </div>
    </Modal>
  )
}
