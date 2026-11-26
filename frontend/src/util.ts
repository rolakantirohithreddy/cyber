export const date = (s: string) =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC',
    month: 'short',
    day: '2-digit',
  }).format(new Date(s))
export const hour = (s: string) =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(s))
export const count = (n: number) =>
  Intl.NumberFormat('en', {
    notation: n >= 10000 ? 'compact' : 'standard',
    maximumFractionDigits: 1,
  }).format(n)
export const message = (e: unknown) =>
  e instanceof Error ? e.message : 'Something went wrong. Please try again.'
export function within(value: string, end: string, days: number) {
  const delta = Date.parse(end) - Date.parse(value)
  return delta >= 0 && delta < days * 86400000
}
export function readLocal<T>(key: string, initial: T): T {
  try {
    const v = localStorage.getItem('prism:' + key)
    return v === null ? initial : (JSON.parse(v) as T)
  } catch {
    return initial
  }
}
export function saveLocal(key: string, value: unknown) {
  localStorage.setItem('prism:' + key, JSON.stringify(value))
}
