# KRONOS — Functional Acceptance Checklist

Checks below reflect code edits and isolated automated/Playwright verification runs completed with `backend/data/kronos.db` and `backend/.env` preserved unchanged (`DB_MATCH=True`, `ENV_MATCH=True`).

## Email OTP, Registration Recovery & Authentication
- [x] `email_service.py` includes RFC 5322 `Date`, `Message-ID`, `Reply-To`, and `Auto-Submitted: auto-generated` headers, omits `X-Mailer`, uses explicit `from_addr`/`to_addrs` envelope arguments, checks refused-recipient dictionaries, and sends clean white-card HTML + plain-text emails.
- [x] Structured diagnostic logging correlates `request_id` via ContextVar and always masks recipient email addresses (`al****@example.com`), never logging raw OTPs or SMTP passwords.
- [x] Re-registering an unverified email surfaces `Continue Email Verification` safely on `409`/password mismatch and enforces cooldown on matching recovery rather than locking users out or leaking credentials.
- [x] Full browser flow (`/register` -> SMTP MIME capture -> `/verify-otp` -> `/login` -> immediate `/app` redirect -> reload persistence -> logout) passed in Playwright (`verify_final_browser.mjs`).
- [ ] Real Gmail inbox delivery verified by user running `scripts/verify_registration_e2e.py --email <your_real_email>` and confirming inbox receipt interactively.

## Design System, Public Website & Visual Polish
- [x] Light (`#F6F7FB` / `#FFFFFF`) and Dark (`#0B0B14` / `#141422`) Aurora tokens locked in `index.css`, `tailwind.config.js`, and `index.html`; legacy dark-only `slate-*` / `obsidian-*` styling removed (`docs/DESIGN_SYSTEM.md`).
- [x] Public homepage `/` renders AWS-inspired header (`Platform`, `Technology`, `Solutions`, `Research`, `Documentation`, theme switch, `Sign In`/`Create Account`), `Intelligence that sees beyond the threat.` hero with interactive `<HeroNetworkCanvas />`, and 15 plain-English educational sections.
- [x] Auth views (`/login`, `/register`, `/verify-otp`, `/forgot-password`) use two-column `AuthLayout` with `Back to public website`, theme toggle, and password visibility controls.
- [x] Desktop (`1440x900`) and Mobile (`390x844`) Light & Dark screenshots inspected directly via vision (`01`–`20`), verifying clean layout, single-line controls, readable typography, and zero mobile horizontal overflow.

## Simplified 8-Module Navigation & Hidden Research Lab
- [x] Sidebar exposes cleanly: `Overview`, `Network`, `Live Monitoring`, `Threats & Incidents`, `Response Center`, `AI Intelligence`, `Reports & History`, `Settings`.
- [x] Mobile drawer navigation (`Open navigation menu` / `Close navigation menu`) works on narrow viewports.
- [x] `SystemConfig.lab_enabled` defaults to `False`: backend `/system/lab-availability` and `/simulation/*` + `/testing/*` enforce `require_lab_access`, and direct `/app/lab` shows an informative disabled screen.
- [x] Admin toggle in `Settings -> Administration` updates `PATCH /system/settings`; when enabled, `Developer Tools` renders **collapsed by default** and expands cleanly for Analysts & Admins (`Virtual IoT Lab`, `Dataset Replay`, `PCAP Analyzer`, `Demo Walkthrough`).

## Beginner Clarity, Explainability & Incident Response
- [x] `PageIntroBanner` badges distinguish `Live Data`, `Recorded History`, `Controlled Lab / Simulation`, and `Live & Historical` views cleanly.
- [x] Interactive `GlossaryTerm` tooltips explain technical terms (`XGBoost`, `TreeSHAP`, `Risk Score`, `Confidence`, `Network Flow`, `Mitigation`, `Agent Execution`, `RAG`).
- [x] Response Center requires explicit Quarantine confirmation via human-in-the-loop modal prior to firewall block execution, preserves router/gateway exclusions, and supports rollback + analyst notes.
- [x] Virtual IoT Lab (`127.0.0.1` loopback processes + WebSocket terminals), Offline PCAP Analyzer (`HTTP 200`, `Extracted Flows`), and Floating AI Assistant verified live in Playwright.
