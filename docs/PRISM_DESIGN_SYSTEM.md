# KRONOS PRISM — Semantic Design System & UI Architecture

## 1. Visual Language Overview

**KRONOS PRISM** replaces dark single-tone admin templates with a warm, vivid editorial SaaS aesthetic:
- High-contrast **dark charcoal navigation sidebar** (`#191923` in light, `#181824` in dark) anchored permanently on desktop and accessible via slide-over drawer on mobile.
- **Lavender-tinted daylight workspace (`#F0EFF9`)** paired with crisp `#FFFFFF` rounded cards (`20px` radius) and gentle purple-tinted elevation shadows.
- **Dedicated PRISM Dark surface hierarchy (`#11111B` / `#202032` / `#29293D`)** preserving vibrant violet, mint, peach, lime, blue, and orchid accents without inverting the light palette.

## 2. Semantic Colour Tokens (`frontend/src/styles/index.css` & `tailwind.config.js`)

### Core Chromatic Palette

| Token | Hex Value | Primary Usage |
| --- | --- | --- |
| `--prism-violet` | `#7038F5` | Brand primary CTA, active nav gradient start, bar series |
| `--prism-purple` | `#8657FF` | Active nav gradient end, highlight states, focus ring |
| `--prism-blue` | `#43AFE4` | Network telemetry & resolution accents |
| `--prism-mint` | `#50B5A4` | Activity metric card, benign flow indicators, camera online |
| `--prism-peach` | `#FFA477` | Detected threats KPI card, high/medium highlights |
| `--prism-lime` | `#94CD54` | System Health Optimal KPI card |
| `--prism-orchid` | `#EF72C8` | Prism core refraction highlights & SHAP risk gradient |

### Theme Surface Tokens

| Semantic Token | PRISM Light | PRISM Dark |
| --- | --- | --- |
| `--canvas-bg` | `#F0EFF9` | `#11111B` |
| `--surface-primary` | `#FFFFFF` | `#202032` |
| `--surface-secondary` | `#F6F5FC` | `#29293D` |
| `--surface-elevated` | `#ECEAF7` | `#313149` |
| `--sidebar-bg` | `#191923` | `#181824` |
| `--text-primary` | `#202031` | `#F5F3FF` |
| `--text-secondary` | `#62627D` | `#B6B5CC` |
| `--border-subtle` | `#E7E5F1` | `#2E2E46` |

## 3. Typography Hierarchy

- **UI & Display**: `Plus Jakarta Sans` + `Inter` (loaded via `frontend/index.html`) for clear non-technical readability.
- **Technical Monospace (`JetBrains Mono`)**: Reserved strictly for terminal views, IP addresses, MAC addresses, attack class identifiers, and numeric probability tables.

## 4. Accessible Components & Contrast Engineering

- **Gradient KPI Cards**: Violet and Mint gradient cards use crisp `#FFFFFF` ink; lighter Peach (`#FFA477`) and Lime (`#94CD54`) gradient cards automatically switch to `#202031` dark charcoal ink so WCAG contrast passes cleanly across every tile.
- **Native `<dialog>` Modal (`Modal.tsx`)**: Uses browser top-layer `showModal()`, `closedby="any"`, pointer-outside dismissal, and `overscroll-behavior: contain` without redundant ARIA dialog boilerplate.
- **Motion & Forced Colors**: All scroll-triggered Framer Motion reveals respect `useReducedMotion()`, and `index.css` disables non-essential animations under `@media (prefers-reduced-motion: reduce)` alongside clean `forced-colors: active` border fallbacks.

## 5. Gallery — Visual Comparison

| Public Homepage (PRISM Light) | Public Homepage (PRISM Dark) |
| --- | --- |
| ![Public Hero Light](./screenshots/01-public-hero-light-desktop.png) | ![Public Hero Dark](./screenshots/03-public-hero-dark-desktop.png) |

| Overview (PRISM Light) | Overview (PRISM Dark) |
| --- | --- |
| ![Overview Light](./screenshots/08-overview-prism-light-desktop.png) | ![Overview Dark](./screenshots/09-overview-prism-dark-desktop.png) |

| Mobile Public Homepage (390px) | Mobile Overview (390px) |
| --- | --- |
| ![Mobile Public](./screenshots/19-mobile-public-home.png) | ![Mobile Overview](./screenshots/20-mobile-overview.png) |
