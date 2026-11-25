# KRONOS Authoritative Design System Specification

## 1. Visual Philosophy & Anti-Regression Contract

KRONOS uses a dual-theme **"Aurora Light & Atmospheric Charcoal Dark"** design system locked into `frontend/src/styles/index.css`, `frontend/tailwind.config.js`, and `frontend/index.html`.

**Strictly Prohibited Patterns:**
- Do **not** revert to a flat navy-blue admin theme (`obsidian-*` slate monochrome), raw `bg-slate-900` / `text-slate-100` classes, or harsh neon wireframes.
- Do **not** bypass semantic CSS variables (`--canvas-bg`, `--surface-primary`, `--text-primary`, etc.) with fixed dark-only hex colors inside components or charts.
- Do **not** hardcode unverified/fabricated statistics on the public landing page or monitoring cards.

---

## 2. Color Tokens (Exact Source of Truth: `frontend/src/styles/index.css`)

### 2.1 Light Theme (`:root`, `html.light`) — Daylight Aurora
| Token Variable | Tailwind Utility | Hex / Value | Purpose |
|---|---|---|---|
| `--canvas-bg` | `bg-canvas` | `#F6F7FB` | Soft off-white workspace canvas |
| `--surface-primary` | `bg-canvas-primary` | `#FFFFFF` | Cards, panels, sidebar, navigation bars |
| `--surface-secondary` | `bg-canvas-secondary` | `#EEF2FA` | Nested containers, form inputs, secondary pills |
| `--surface-elevated` | `bg-canvas-elevated`, `bg-canvas-hover` | `#E6ECF8` | Hover surfaces, elevated popovers, dropdowns |
| `--border-subtle` | `border-border-subtle`, `border-border-default` | `#E1E7F4` | Default card and divider borders |
| `--border-strong` | `border-border-strong` | `#C5D0E6` | Focused borders, active outlines, modal frames |
| `--text-primary` | `text-text-primary` | `#0F172A` | Primary headings and body copy |
| `--text-secondary` | `text-text-secondary` | `#334155` | Descriptions, table cells, secondary copy |
| `--text-muted` | `text-text-muted`, `text-text-tertiary` | `#5C6B82` | Labels, timestamps, metadata hints |
| `--intelligence-violet` | `violet-intelligence`, `aurora-violet` | `#5B4CF5` | Primary intelligence / active nav highlight |
| `--electric-cyan` | `cyan-electric`, `aurora-cyan` | `#0284C7` | Telemetry / live signal highlight |
| `--signal-emerald` | `emerald-signal`, `status-safe` | `#047857` | Healthy / verified / benign / safe status |
| `--warning-amber` | `amber-warning`, `aurora-amber` | `#B45309` | Caution / simulated-mode / cooldown notice |
| `--threat-crimson` | `crimson-threat` | `#DC2626` | Critical alert / attack / quarantine warning |
| `--info-blue` | `blue-info` | `#1D4ED8` | Informational status accents |
| `--btn-primary-bg` | `.kronos-btn-primary` | `linear-gradient(135deg, #4F46E5 0%, #0284C7 100%)` | Primary CTA fill with `#FFFFFF` foreground |

### 2.2 Dark Theme (`html.dark`) — Atmospheric Charcoal & Deep Violet
| Token Variable | Tailwind Utility | Hex / Value | Purpose |
|---|---|---|---|
| `--canvas-bg` | `bg-canvas` | `#0B0B14` | Deep charcoal atmospheric canvas |
| `--surface-primary` | `bg-canvas-primary` | `#141422` | Primary cards and sidebar containers |
| `--surface-secondary` | `bg-canvas-secondary` | `#10101C` | Inset surfaces, code/log wells, inputs |
| `--surface-elevated` | `bg-canvas-elevated`, `bg-canvas-hover` | `#1D1D30` | Elevated states and interactive hover surfaces |
| `--border-subtle` | `border-border-subtle`, `border-border-default` | `#28273E` | Crisp card boundaries without harsh white lines |
| `--border-strong` | `border-border-strong` | `#3E3C5E` | Focused rings, modal borders |
| `--text-primary` | `text-text-primary` | `#F8FAFC` | Crisp light headings & body copy |
| `--text-secondary` | `text-text-secondary` | `#CBD5E1` | Secondary labels & explanations |
| `--text-muted` | `text-text-muted`, `text-text-tertiary` | `#94A3B8` | Muted metadata & timestamps |
| `--intelligence-violet` | `violet-intelligence`, `aurora-violet` | `#A78BFA` | High-contrast violet accent on dark surfaces |
| `--electric-cyan` | `cyan-electric`, `aurora-cyan` | `#38BDF8` | High-contrast cyan live signal accent |
| `--signal-emerald` | `emerald-signal`, `status-safe` | `#2DD4BF` | Crisp teal/emerald healthy status |
| `--warning-amber` | `amber-warning`, `aurora-amber` | `#FBBF24` | Attention / simulation indicator |
| `--threat-crimson` | `crimson-threat` | `#FB7185` | Alert / attack accent with `--glow-threat-shadow` |
| `--info-blue` | `blue-info` | `#60A5FA` | Informational badges |
| `--btn-primary-bg` | `.kronos-btn-primary` | `linear-gradient(135deg, #6366F1 0%, #0EA5E9 100%)` | Primary CTA gradient with `#FFFFFF` foreground |

---

## 3. Typography & Hierarchy

- **Display / Headings**: `'Space Grotesk', 'Inter', sans-serif` (`font-display`)
- **UI & Explanations**: `'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif` (`font-sans`)
- **Telemetry, IP Addresses, Latency & Hashes**: `'JetBrains Mono', 'SFMono-Regular', Consolas, monospace` (`font-mono` paired with `.tabular-nums`)
- **FOUC Prevention**: `frontend/index.html` resolves `localStorage['kronos-theme']` (`light`, `dark`, or `system`) pre-paint and applies `light` / `dark` to `<html>` before hydration; `frontend/src/stores/themeStore.ts` keeps theme preferences synchronized.

---

## 4. Layout & Navigation Architecture

### 4.1 Public Website (`/`)
- AWS-inspired sticky navigation (`Platform`, `Technology`, `Solutions`, `Research`, `Documentation`, Theme switcher, `Sign In` / `Create Account` or `Launch Console` / `Account`).
- Interactive `<HeroNetworkCanvas />` paired with plain-English cybersecurity storytelling and interactive architecture/TreeSHAP/multi-agent explorers.

### 4.2 Authentication Experience (`/login`, `/register`, `/verify-otp`, `/forgot-password`)
- Two-column `AuthLayout`: atmospheric brand context on the left (desktop), clean focused form panel on the right, paired with a persistent `Back to public website` header link and Light/Dark theme switch.

### 4.3 Simplified Authenticated Console (`/app/*`)
Eight primary modules visible to authenticated operators (`Sidebar.tsx` + `TopCommandBar.tsx` + mobile drawer):
1. `Overview` (`/app`, `/app/vitals`, `/app/notifications`)
2. `Network` (`/app/network`, `/app/devices`, `/app/topology`)
3. `Live Monitoring` (`/app/monitoring`)
4. `Threats & Incidents` (`/app/incidents`, `/app/incidents/:id`)
5. `Response Center` (`/app/response`) — with plain-English recommendations + confirmation modal prior to Quarantine
6. `AI Intelligence` (`/app/ai`, `/app/agents`, `/app/model`, `/app/knowledge`)
7. `Reports & History` (`/app/reports`, `/app/logs`)
8. `Settings` (`/app/settings`, `/app/profile`) — Visual Light/Dark theme picker + alerts + Admin policy tab

**Hidden Research Laboratory / Developer Tools** (`LabProtectedRoute` + `/system/lab-availability`):
- Hidden from the sidebar whenever `lab_enabled = False` (default) or for `viewer` accounts.
- When enabled by an Admin in `Settings -> Administration` (`PATCH /system/settings`), renders as a **collapsed-by-default** `Developer Tools` group containing `Virtual IoT Lab` (`/app/lab`), `Dataset Replay` (`/app/replay`), `PCAP Analyzer` (`/app/pcap`), and `Demo Walkthrough` (`/app/presentation`).

### 4.4 Beginner-Friendly Clarity Components
- `PageIntroBanner` (`frontend/src/components/ui/GlossaryTerm.tsx`): clearly labels whether each page displays `Live Data`, `Recorded History`, `Controlled Lab / Simulation`, or `Live & Historical`, explains what the page does, and states the next recommended action.
- `GlossaryTerm`: inline accessible tooltips explaining `xgboost`, `shap`, `risk score`, `confidence`, `network flow`, `mitigation`, `agent execution`, and `rag` in plain English.
