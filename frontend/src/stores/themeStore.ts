import { create } from 'zustand'

export type ThemeMode = 'dark' | 'light' | 'system'

interface ThemeState {
  theme: ThemeMode
  resolvedTheme: 'dark' | 'light'
  setTheme: (mode: ThemeMode) => void
  setResolvedTheme: (mode: 'dark' | 'light') => void
  toggleTheme: () => void
}

function applyThemeToDocument(theme: 'dark' | 'light') {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  if (theme === 'dark') {
    root.classList.add('dark')
    root.classList.remove('light')
    root.style.colorScheme = 'dark'
  } else {
    root.classList.remove('dark')
    root.classList.add('light')
    root.style.colorScheme = 'light'
  }
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) {
    meta.setAttribute('content', theme === 'dark' ? '#11111B' : '#F0EFF9')
  }
}

export const useThemeStore = create<ThemeState>((set, get) => {
  const getStoredTheme = (): ThemeMode => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        return (window.localStorage.getItem('kronos-theme') as ThemeMode) || 'light'
      }
    } catch {}
    return 'light'
  }

  const initialTheme = getStoredTheme()
  const resolved =
    initialTheme === 'system'
      ? typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light'
      : initialTheme === 'dark'
      ? 'dark'
      : 'light'

  applyThemeToDocument(resolved)

  return {
    theme: initialTheme,
    resolvedTheme: resolved,

    setTheme: (theme: ThemeMode) => {
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.setItem('kronos-theme', theme)
        }
      } catch {}
      if (theme !== 'system') {
        applyThemeToDocument(theme)
        set({ theme, resolvedTheme: theme })
      } else {
        const isDark =
          typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches
        const res = isDark ? 'dark' : 'light'
        applyThemeToDocument(res)
        set({ theme, resolvedTheme: res })
      }
    },

    setResolvedTheme: (resolvedTheme: 'dark' | 'light') => {
      applyThemeToDocument(resolvedTheme)
      set({ resolvedTheme })
    },

    toggleTheme: () => {
      const current = get().resolvedTheme
      const next = current === 'dark' ? 'light' : 'dark'
      get().setTheme(next)
    },
  }
})
