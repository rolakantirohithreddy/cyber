import React from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { FlaskConical, Lock, Settings, ArrowLeft } from 'lucide-react'
import { useAuthStore } from '@/stores/authStore'
import { getLabAvailabilityApi } from '@/services/api/system'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'

interface LabProtectedRouteProps {
  children: React.ReactNode
}

export const LabProtectedRoute: React.FC<LabProtectedRouteProps> = ({ children }) => {
  const navigate = useNavigate()
  const { user, token } = useAuthStore()

  const { data: availability, isLoading } = useQuery({
    queryKey: ['lab-availability'],
    queryFn: getLabAvailabilityApi,
    enabled: Boolean(token),
    staleTime: 10000,
  })

  const role = (user?.role || 'viewer').toLowerCase()
  const isRoleEligible = role === 'admin' || role === 'analyst'

  if (isLoading) {
    return (
      <div className="min-h-[320px] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-sm text-text-secondary">
          <div className="w-7 h-7 rounded-full border-2 border-violet-intelligence border-t-transparent animate-spin" />
          <span>Verifying Developer Tools authorization...</span>
        </div>
      </div>
    )
  }

  if (!isRoleEligible || !availability?.authorized) {
    return (
      <div className="max-w-2xl mx-auto py-12 px-4">
        <Card className="p-8 text-center space-y-5 border-border-strong">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-violet-intelligence/12 border border-violet-intelligence/30 flex items-center justify-center text-violet-intelligence">
            {!isRoleEligible ? <Lock className="w-7 h-7" /> : <FlaskConical className="w-7 h-7" />}
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-xl font-bold text-text-primary">
              {!isRoleEligible
                ? 'Research Laboratory Access Restricted'
                : 'Developer Tools & Research Lab Disabled'}
            </h1>
            <p className="text-sm text-text-secondary leading-relaxed">
              {!isRoleEligible
                ? 'The Virtual IoT Laboratory, Dataset Replay, and PCAP testing utilities require Analyst or Administrator authorization.'
                : 'Research and simulation tools are currently turned off by administrator policy so standard operations stay clean and uncluttered.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Button variant="outline" onClick={() => navigate('/app')} leftIcon={<ArrowLeft className="w-4 h-4" />}>
              Return to Overview
            </Button>
            {role === 'admin' && (
              <Button
                variant="primary"
                onClick={() => navigate('/app/settings?tab=admin')}
                leftIcon={<Settings className="w-4 h-4" />}
              >
                Enable in Settings &rarr; Administration
              </Button>
            )}
          </div>
        </Card>
      </div>
    )
  }

  return <>{children}</>
}
