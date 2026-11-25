import React, { useEffect, useState } from 'react'
import { KeyRound, ShieldCheck, User as UserIcon, Save, CheckCircle2 } from 'lucide-react'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Input } from '@/components/ui/Input'
import { changePasswordApi, getProfileApi, updateProfileApi } from '@/services/api/auth'
import { useAuthStore } from '@/stores/authStore'
import { useNotificationStore } from '@/stores/notificationStore'

export const ProfilePage: React.FC = () => {
  const { user, checkAuth } = useAuthStore()
  const { addToast } = useNotificationStore()

  const [fullName, setFullName] = useState(user?.full_name || '')
  const [savingProfile, setSavingProfile] = useState(false)

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [changingPw, setChangingPw] = useState(false)

  useEffect(() => {
    getProfileApi()
      .then((profile) => {
        setFullName(profile.full_name || '')
      })
      .catch(() => {})
  }, [])

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingProfile(true)
    try {
      const updated = await updateProfileApi({ full_name: fullName.trim() || null })
      localStorage.setItem('kronos-user', JSON.stringify(updated))
      await checkAuth()
      addToast({ title: 'Profile Updated', message: 'Account details saved successfully.', type: 'success' })
    } catch (err: any) {
      addToast({
        title: 'Update Failed',
        message: err?.response?.data?.detail || err.message || 'Unable to update profile.',
        type: 'danger',
      })
    } finally {
      setSavingProfile(false)
    }
  }

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (newPassword.length < 8) {
      addToast({ title: 'Weak Password', message: 'New password must be at least 8 characters.', type: 'warning' })
      return
    }
    if (newPassword !== confirmPassword) {
      addToast({ title: 'Mismatch', message: 'New passwords do not match.', type: 'warning' })
      return
    }
    setChangingPw(true)
    try {
      await changePasswordApi(currentPassword, newPassword, confirmPassword)
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      addToast({ title: 'Password Updated', message: 'Your account password has been changed.', type: 'success' })
    } catch (err: any) {
      addToast({
        title: 'Password Change Failed',
        message: err?.response?.data?.detail || err.message || 'Unable to change password.',
        type: 'danger',
      })
    } finally {
      setChangingPw(false)
    }
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs uppercase tracking-widest text-aurora-cyan">
            Account
          </span>
          <span className="text-text-tertiary">/</span>
          <span className="text-xs text-text-secondary">Operator Profile</span>
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-text-primary font-display flex items-center gap-3 mt-1">
          <UserIcon className="w-6 h-6 text-aurora-cyan" />
          User Profile &amp; Credentials
        </h1>
        <p className="text-sm text-text-secondary mt-1">
          Manage your identity details, verification posture, and account password
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card className="p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-border-subtle pb-3">
            <h2 className="text-sm font-semibold text-text-primary flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-status-safe" />
              Identity &amp; Role
            </h2>
            <Badge variant="info" className="font-mono uppercase text-[10px]">
              {user?.role || 'analyst'}
            </Badge>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-4 text-xs">
            <div>
              <label className="block font-mono text-text-secondary mb-1">Email Address</label>
              <Input value={user?.email || ''} disabled readOnly className="opacity-75 font-mono" />
            </div>

            <div>
              <label className="block font-mono text-text-secondary mb-1">Display Name</label>
              <Input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Enter full name"
              />
            </div>

            <div className="flex items-center justify-between p-3 rounded-lg bg-canvas-elevated border border-border-subtle">
              <span className="font-mono text-text-secondary">Email Verification</span>
              <span className="flex items-center gap-1.5 font-mono text-status-safe font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {user?.is_verified ? 'Verified' : 'Pending'}
              </span>
            </div>

            <Button type="submit" variant="primary" size="sm" disabled={savingProfile} icon={<Save className="w-3.5 h-3.5" />}>
              {savingProfile ? 'Saving...' : 'Save Profile'}
            </Button>
          </form>
        </Card>

        <Card className="p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-border-subtle pb-3">
            <h2 className="text-sm font-semibold text-text-primary flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-aurora-amber" />
              Update Password
            </h2>
            <Badge variant="outline" className="font-mono text-[10px]">Min 8 chars</Badge>
          </div>

          <form onSubmit={handleChangePassword} className="space-y-4 text-xs">
            <div>
              <label className="block font-mono text-text-secondary mb-1">Current Password</label>
              <Input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="block font-mono text-text-secondary mb-1">New Password</label>
              <Input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                minLength={8}
                required
              />
            </div>
            <div>
              <label className="block font-mono text-text-secondary mb-1">Confirm New Password</label>
              <Input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                minLength={8}
                required
              />
            </div>
            <Button type="submit" variant="secondary" size="sm" disabled={changingPw}>
              {changingPw ? 'Updating...' : 'Change Password'}
            </Button>
          </form>
        </Card>
      </div>
    </div>
  )
}

export default ProfilePage
