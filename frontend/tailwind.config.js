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
        sidebar: {
          DEFAULT: 'var(--sidebar-bg)',
          surface: 'var(--sidebar-surface)',
          border: 'var(--sidebar-border)',
          text: 'var(--sidebar-text)',
          muted: 'var(--sidebar-muted)',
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
        prism: {
          violet: 'var(--prism-violet)',
          purple: 'var(--prism-purple)',
          blue: 'var(--prism-blue)',
          mint: 'var(--prism-mint)',
          peach: 'var(--prism-peach)',
          lime: 'var(--prism-lime)',
          orchid: 'var(--prism-orchid)',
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
          glow: 'rgba(67, 175, 228, 0.18)',
        },
        violet: {
          intelligence: 'var(--intelligence-violet)',
          glow: 'rgba(112, 56, 245, 0.2)',
        },
        emerald: {
          signal: 'var(--signal-emerald)',
          glow: 'rgba(80, 181, 164, 0.18)',
        },
        amber: {
          warning: 'var(--warning-amber)',
          glow: 'rgba(255, 164, 119, 0.2)',
        },
        crimson: {
          threat: 'var(--threat-crimson)',
          glow: 'rgba(232, 74, 95, 0.18)',
        },
        blue: {
          info: 'var(--info-blue)',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', 'Inter', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'SFMono-Regular', 'Consolas', 'monospace'],
      },
      borderRadius: {
        card: '20px',
        pill: '9999px',
      },
      boxShadow: {
        'prism-card': 'var(--panel-shadow)',
        'prism-float': 'var(--float-shadow)',
        'prism-violet': 'var(--glow-violet-shadow)',
        'obsidian-glow': 'var(--glow-cyan-shadow)',
        'threat-glow': 'var(--glow-threat-shadow)',
        'violet-glow': 'var(--glow-violet-shadow)',
        'panel': 'var(--panel-shadow)',
      },
    },
  },
  plugins: [],
}
