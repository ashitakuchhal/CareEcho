# CareEcho — Voice-First Multilingual Patient Care & Documentation

> **Hackathon Prototype Notice:** CareEcho uses fictional demonstration data and demo role switching. It is **not** clinically certified, does **not** diagnose conditions, prescribe medications, or replace hospital medical records or emergency care.

CareEcho helps patients — especially elderly individuals, postoperative patients, and people with limited mobility — communicate everyday health experiences through natural speech and converts those updates into structured, confirmed, timestamped records shared across authorized care teams..

## Key Features

- **Voice-First 6-Step Workflow:** Initiation with spoken prompt, continuous/interim live transcription (with adjustable pause tolerance for elderly/hesitant speech), local multi-clause NLP extraction, single-question clarification, spoken readback with verbal/button confirmation (`Yes`, `Change it`, `Repeat`, `Cancel`), and persistent SQLite storage.
- **No Paid API Keys Required:** Local rule-based multilingual parser (`server/nlpExtractor.ts`) and browser-native `SpeechRecognition` / `SpeechSynthesis` APIs, with full manual text-entry fallbacks.
- **Multilingual Support (5 Languages):** English (`en-IN`), Hindi (`hi-IN`), Tamil (`ta-IN`), Marathi (`mr-IN`), and Bengali (`bn-IN`), including mixed-language code-switching (Hinglish & Tanglish).
- **Seven Interconnected Sections Sharing One Patient Record:**
  1. **Patient Journal** — Daily pain, sleep, mood, and symptom observations with voice/manual entry and audit-tracked corrections.
  2. **Medication Tracker** — Fictional prescribed schedules, missed-dose reporting (`Reported – Pending Verification`), and clinician-only administration verification.
  3. **Doctor's Dashboard** — Assigned patients, flagged urgent observations, longitudinal pain/sleep trends, and clinical history.
  4. **Nursing Log** — Vital signs (BP, HR, Temp, SpO2), shift notes, voice-to-vitals preview/confirm, and pending missed-dose verification.
  5. **Physiotherapy & Recovery** — Exercises, walking steps, assistance levels, rehabilitation milestones, and mobility charts.
  6. **Caregiver Portal** — Linked patient updates strictly scoped by patient-controlled sharing permissions.
  7. **Progress & Insights** — Unified chronological timeline, real-data Recharts trends (never fabricated), adherence summary, and audit trail.
- **Safety & Urgent Flagging:** Configurable demonstration escalation rules (e.g., severe breathing difficulty, chest pain, loss of consciousness, severe bleeding) that flag records and notify assigned clinicians immediately.

## Technology Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, Lucide React, Recharts
- **Backend:** Node.js 24, Express
- **Database:** SQLite (`node:sqlite` built-in `DatabaseSync`) with persistent storage
- **Voice:** Browser Web Speech API (`SpeechRecognition` & `SpeechSynthesis`) with manual text fallback

## Project Structure

```text
CareEcho/
├── client/                  # React + Vite + Tailwind frontend
│   └── src/
│       ├── components/      # Reusable VoiceAssistantModal
│       ├── i18n/            # Translations (en-IN, hi-IN, ta-IN, mr-IN, bn-IN)
│       ├── sections/        # All 7 sections + About CareEcho
│       └── utils/           # Browser SpeechRecognition & SpeechSynthesis helpers
├── database/                # SQLite connection, schema, and fictional demo seed data
├── server/                  # Express API, role permissions, audit logger, local NLP extractor
├── shared/                  # Shared TypeScript domain types
├── Dockerfile
├── docker-compose.yml
├── .env.example
└── package.json
```

## Running with Docker (Recommended)

Launch the full application with one command (no `.env` or API keys needed):

```bash
docker compose up --build
```

Then open **http://localhost:3000** in your browser.  
SQLite records persist across container restarts via the `careecho-data` Docker volume (`/app/data/careecho.db`).

Health check endpoint: `GET http://localhost:3000/api/health`

## Running Locally (Development or Production Build)

Requires Node.js 22.5+ (tested on Node 24/26):

```bash
npm install
npm run build
npm start
```

Open **http://localhost:3000** (or run `npm run dev` for Vite hot reload on port 5173 + Express API on port 3000).

## Demo Login Instructions

On the initial screen, select any fictional demonstration account:

- **Patient:** Raghavendra Rao (`CE-PAT-1001`), Meenakshi Sundaram (`CE-PAT-1002`), or Subhashini Kulkarni (`CE-PAT-1003`)
- **Doctor:** Dr. Ananya Deshmukh (assigned to all 3 demo patients)
- **Nurse:** Nurse Kavita Nair (assigned to all 3 demo patients)
- **Physiotherapist:** Arjun Menon, PT (assigned to `CE-PAT-1001`, `CE-PAT-1002`, `CE-PAT-1003`)
- **Family Caregiver:** Priya Rao (linked **only** to `CE-PAT-1001` with patient-controlled sharing permissions)

You can also switch between demo roles at any time using the top-bar **Demo Role Switcher** for live hackathon evaluation.

## Supported Languages & Browser Speech Limitations

- Supported UI & speech locales: `en-IN`, `hi-IN`, `ta-IN`, `mr-IN`, `bn-IN`.
- `SpeechRecognition` support varies by browser (best supported in desktop/Android Chrome and Edge; unsupported in some browsers/headless environments).
- Regional Indian accents, elderly speech cadence, and code-switched phrases are supported on a best-effort basis. CareEcho **always** displays the raw recognized transcript for manual correction and provides full manual text entry and quick demo chips when microphone access is unavailable.

## Known Prototype, Safety & Privacy Limitations

1. **Demo Authentication:** Role selection uses a header-based demo account switcher (`x-user-id`) for hackathon demonstration only — do not deploy without real authentication, session tokens, and HTTPS.
2. **Non-Diagnostic Scope:** CareEcho is a documentation and care-coordination tool. It never diagnoses conditions, prescribes drugs, or recommends modifying medication doses.
3. **Illustrative Escalation Rules:** Urgent symptom triggers are prototype examples and must be reviewed, configured, and approved by a participating healthcare facility prior to any clinical use.
4. **Audio Privacy:** CareEcho does not record or store raw microphone audio. When browser speech recognition is active, the browser itself may process audio through its built-in speech service.
5. **Fictional Data Only:** All pre-seeded patients, prescriptions, and clinical logs are completely fictional demonstration records.
