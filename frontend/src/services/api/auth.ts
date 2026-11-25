import { apiClient } from './client'
import type { LoginResponse, RegisterRequest, User } from './types'

export async function loginApi(email: string, password: string): Promise<LoginResponse> {
  const { data } = await apiClient.post<LoginResponse>('/auth/login', { email, password })
  return data
}

export interface RegisterApiResponse {
  message: string
  email: string
  cooldown_seconds?: number
  expires_in_minutes?: number
  recovery_mode?: boolean
  delivery_status?: string
  delivery_note?: string
  message_id?: string
}

export async function registerApi(payload: RegisterRequest): Promise<RegisterApiResponse> {
  const { data } = await apiClient.post<RegisterApiResponse>('/auth/register', payload)
  return data
}

export async function verifyOtpApi(email: string, otp_code: string): Promise<{ message: string }> {
  const { data } = await apiClient.post<{ message: string }>('/auth/verify-otp', { email, otp_code })
  return data
}

export async function resendOtpApi(email: string): Promise<{
  message: string
  cooldown_seconds?: number
  delivery_status?: string
  delivery_note?: string
}> {
  const { data } = await apiClient.post<{
    message: string
    cooldown_seconds?: number
    delivery_status?: string
    delivery_note?: string
  }>('/auth/resend-otp', { email })
  return data
}

export async function getProfileApi(): Promise<User> {
  const { data } = await apiClient.get<User>('/auth/me')
  return data
}

export async function updateProfileApi(payload: { full_name?: string | null }): Promise<User> {
  const { data } = await apiClient.patch<User>('/auth/me', payload)
  return data
}

export async function forgotPasswordApi(email: string): Promise<{ message: string }> {
  const { data } = await apiClient.post<{ message: string }>('/auth/forgot-password', { email })
  return data
}

export async function resetPasswordApi(email: string, otp_code: string, new_password: string): Promise<{ message: string }> {
  const { data } = await apiClient.post<{ message: string }>('/auth/reset-password', {
    email,
    otp_code,
    new_password,
  })
  return data
}

export async function changePasswordApi(current_password: string, new_password: string, confirm_password: string): Promise<{ message: string }> {
  const { data } = await apiClient.post<{ message: string }>('/auth/change-password', {
    current_password,
    new_password,
    confirm_password,
  })
  return data
}
