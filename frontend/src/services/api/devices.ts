import { apiClient } from './client'
import type { DiscoveredDevice, PinDeviceRequest } from './types'

export async function listDevicesApi(refresh = false): Promise<DiscoveredDevice[]> {
  const { data } = await apiClient.get<DiscoveredDevice[]>('/devices', {
    params: { refresh },
  })
  return data
}

export async function pinDeviceApi(payload: PinDeviceRequest): Promise<{ status: string; device: DiscoveredDevice }> {
  const { data } = await apiClient.post<{ status: string; device: DiscoveredDevice }>('/devices/pin', payload)
  return data
}

export async function unpinDeviceApi(macOrIp: string): Promise<{ status: string }> {
  const { data } = await apiClient.delete<{ status: string }>(`/devices/pin/${encodeURIComponent(macOrIp)}`)
  return data
}

export interface PairingCodeResponse {
  pairing_code: string
  expires_in_seconds: number
  status: string
  instructions: string
}

export interface PairingStatusResponse {
  code: string
  status: 'pending' | 'paired' | 'expired'
  label: string
  node_info?: {
    hostname: string
    agent_version: string
    paired_at: string
    device_count: number
    devices: any[]
  }
  expires_in_seconds: number
}

export async function updateTrustedDeviceApi(
  id: string | number,
  payload: { device_type?: string; nickname?: string | null; ip?: string }
): Promise<{ status: string; device: DiscoveredDevice }> {
  const { data } = await apiClient.patch<{ status: string; device: DiscoveredDevice }>(
    `/devices/trusted/${encodeURIComponent(String(id))}`,
    payload
  )
  return data
}

export async function createPairingCodeApi(
  label = 'Remote IoT Station',
  expected_ip?: string | null
): Promise<PairingCodeResponse> {
  const { data } = await apiClient.post<PairingCodeResponse>('/devices/pairing/create', {
    label,
    expected_ip: expected_ip || undefined,
  })
  return data
}

export async function revokePairingCodeApi(code: string): Promise<{ code: string; status: string }> {
  const { data } = await apiClient.post<{ code: string; status: string }>(
    `/devices/pairing/${encodeURIComponent(code)}/revoke`
  )
  return data
}

export async function getPairingStatusApi(code: string): Promise<PairingStatusResponse> {
  const { data } = await apiClient.get<PairingStatusResponse>(`/devices/pairing/status/${encodeURIComponent(code)}`)
  return data
}

export async function listRemoteNodesApi(): Promise<any[]> {
  const { data } = await apiClient.get<any[]>('/devices/remote/nodes')
  return data
}

export async function toggleRemoteNodeMonitoringApi(target: string, enabled: boolean): Promise<any> {
  const { data } = await apiClient.post(
    `/devices/remote/${encodeURIComponent(target)}/monitor`,
    null,
    { params: { enabled } }
  )
  return data
}

export async function disconnectRemoteNodeApi(target: string): Promise<any> {
  const { data } = await apiClient.post(`/devices/remote/${encodeURIComponent(target)}/disconnect`)
  return data
}
