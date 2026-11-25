/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        canvas: {
          DEFAULT: 'var(--canvas-bg)',
          primary: 'var(--surface-primary)',
          secondary: 'var(--surface-secondary)',
          elevated: 'var(--surface-elevated)',
          hover: 'var(--surface-elevated)',
        },
        border: {
          subtle: 'var(--border-subtle)',
          strong: 'var(--border-strong)',
          default: 'var(--border-subtle)',
        },
        text: {
          primary: 'var(--text-primary)',
          secondary: 'var(--text-secondary)',
          muted: 'var(--text-muted)',
          tertiary: 'var(--text-muted)',
        },
        aurora: {
          cyan: 'var(--electric-cyan)',
          violet: 'var(--intelligence-violet)',
          amber: 'var(--warning-amber)',
        },
        status: {
          safe: 'var(--signal-emerald)',
        },
        cyan: {
          electric: 'var(--electric-cyan)',
          glow: 'rgba(14, 165, 233, 0.16)',
        },
        violet: {
          intelligence: 'var(--intelligence-violet)',
          glow: 'rgba(99, 102, 241, 0.16)',
        },
        emerald: {
          signal: 'var(--signal-emerald)',
          glow: 'rgba(16, 185, 129, 0.16)',
        },
        amber: {
          warning: 'var(--warning-amber)',
          glow: 'rgba(245, 158, 11, 0.16)',
        },
        crimson: {
          threat: 'var(--threat-crimson)',
          glow: 'rgba(239, 68, 68, 0.16)',
        },
        blue: {
          info: 'var(--info-blue)',
        },
      },
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
        display: ['Space Grotesk', 'Inter', 'sans-serif'],
        mono: ['JetBrains Mono', 'SFMono-Regular', 'Consolas', 'monospace'],
      },
      animation: {
        'pulse-subtle': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'ping-slow': 'ping 2.4s cubic-bezier(0, 0, 0.2, 1) infinite',
        'spin-slow': 'spin 16s linear infinite',
      },
      boxShadow: {
        'obsidian-glow': 'var(--glow-cyan-shadow)',
        'threat-glow': 'var(--glow-threat-shadow)',
        'violet-glow': 'var(--glow-violet-shadow)',
        'panel': 'var(--panel-shadow)',
      },
    },
  },
  plugins: [],
}
