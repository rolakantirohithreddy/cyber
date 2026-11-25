# KRONOS Security Operations — Frontend

## Overview
This directory is exclusively dedicated to the KRONOS frontend application.

## Architecture Guidelines
- **Framework**: Modern React + TypeScript + Vite.
- **Styling**: Tailwind CSS + Lucide Icons + Framer Motion.
- **Isolation**: All frontend dependencies, configurations (`package.json`, `vite.config.ts`, `tsconfig.json`), and source files (`src/`) reside exclusively inside `security/frontend/`.
- **Backend API Integration**: Connects to the KRONOS backend running at `http://127.0.0.1:8000` (FastAPI REST APIs and Server-Sent Events at `/events/stream`).

## Startup
To start the frontend development server:
```powershell
# From the project root:
.\start_frontend.ps1

# Or directly inside frontend:
cd frontend
npm install
npm run dev
```
