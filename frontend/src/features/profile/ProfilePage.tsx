import React, { useEffect, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { User as UserIcon, KeyRound, CheckCircle2, Eye, EyeOff } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { useAuthStore } from '@/stores/authStore'
import { changePasswordApi, updateProfileApi } from '@/services/api/auth'
import { useNotificationStore } from '@/stores/notificationStore'
import { formatTimestamp } from '@/utils/formatters'

export const ProfilePage: React.FC = () => {
  const { user, checkAuth } = useAuthStore()
  const addToast = useNotificationStore((s) => s.addToast)

  const [fullName, setFullName] = useState(user?.full_name || '')
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPasswords, setShowPasswords] = useState(false)

  useEffect(() => {
    if (user?.full_name !== undefined) {
      setFullName(user.full_name || '')
    }
  }, [user])

  const profileMutation = useMutation({
    mutationFn: () => updateProfileApi({ full_name: fullName.trim() || null }),
    onSuccess: () => {
      checkAuth()
      addToast({ type: 'success', title: 'Profile Updated', message: 'Display name saved cleanly.' })
    },
    onError: (err: any) => {
      addToast({
        type: 'danger',
        title: 'Update Failed',
        message: err?.response?.data?.detail || 'Unable to save profile.',
      })
    },
  })

  const passwordMutation = useMutation({
    mutationFn: () => changePasswordApi(currentPassword, newPassword, confirmPassword),
    onSuccess: (res) => {
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      addToast({ type: 'success', title: 'Password Changed', message: res.message || 'Password updated.' })
    },
    onError: (err: any) => {
      addToast({
        type: 'danger',
        title: 'Password Error',
        message: err?.response?.data?.detail || 'Verify your current password and confirm matching 8+ chars.',
      })
    },
  })

  return (
    <div className="max-w-4xl grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
      <Card>
        <CardHeader>
          <CardTitle>
            <UserIcon className="w-4 h-4 text-violet-intelligence" />
            Operator Identity
          </CardTitle>
          <Badge variant="emerald">
            {user?.is_verified ? 'Verified Account' : 'Unverified'}
          </Badge>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="p-4 rounded-2xl bg-canvas-secondary border border-border-subtle space-y-2 text-xs sm:text-sm">
            <div className="flex justify-between">
              <span className="text-text-secondary">Email</span>
              <span className="font-mono font-semibold text-text-primary">{user?.email}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-text-secondary">Access Role</span>
              <span className="capitalize font-bold text-violet-intelligence">{user?.role}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-text-secondary">Member Since</span>
              <span className="text-text-primary">{formatTimestamp(user?.created_at)}</span>
            </div>
          </div>

          <Input
            label="Display Name"
            placeholder="Your name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
          />

          <Button
            variant="primary"
            isLoading={profileMutation.isPending}
            onClick={() => profileMutation.mutate()}
            leftIcon={<CheckCircle2 className="w-4 h-4" />}
          >
            Save Profile
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            <KeyRound className="w-4 h-4 text-prism-mint" />
            Update Password
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (newPassword !== confirmPassword) {
                addToast({ type: 'warning', title: 'Mismatch', message: 'New password confirmation does not match.' })
                return
              }
              passwordMutation.mutate()
            }}
            className="space-y-4"
          >
            <Input
              type={showPasswords ? 'text' : 'password'}
              label="Current Password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
              rightIcon={
                <button
                  type="button"
                  onClick={() => setShowPasswords((v) => !v)}
                  aria-label={showPasswords ? 'Hide passwords' : 'Show passwords'}
                  className="p-1 text-text-muted hover:text-text-primary"
                >
                  {showPasswords ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              }
            />
            <Input
              type={showPasswords ? 'text' : 'password'}
              label="New Password (8+ chars)"
              autoComplete="new-password"
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
            />
            <Input
              type={showPasswords ? 'text' : 'password'}
              label="Confirm New Password"
              autoComplete="new-password"
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
            />
            <Button
              type="submit"
              variant="primary"
              className="w-full"
              isLoading={passwordMutation.isPending}
            >
              Change Password
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
export default ProfilePage
