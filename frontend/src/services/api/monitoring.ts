import { apiClient } from './client'
import type { MonitoringLogEntry, MonitoringStatus, NetworkInterface } from './types'

export async function getMonitoringStatusApi(): Promise<MonitoringStatus> {
  const { data } = await apiClient.get<MonitoringStatus>('/monitoring/status')
  return data
}

export async function startMonitoringApi(payload: {
  target_ip: string
  gateway_ip?: string | null
  interface?: string | null
}): Promise<any> {
  const { data } = await apiClient.post('/monitoring/start', payload)
  return data
}

export async function stopMonitoringApi(target_ip?: string | null): Promise<any> {
  const { data } = await apiClient.post('/monitoring/stop', { target_ip })
  return data
}

export async function getMonitoringInterfacesApi(): Promise<NetworkInterface[]> {
  const { data } = await apiClient.get<NetworkInterface[]>('/monitoring/interfaces')
  return data
}

export async function getMonitoringLogsApi(): Promise<MonitoringLogEntry[]> {
  const { data } = await apiClient.get<MonitoringLogEntry[]>('/monitoring/logs')
  return data
}
