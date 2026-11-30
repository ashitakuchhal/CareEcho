# CareEcho — Voice-First Multilingual Patient Care & Documentation

<p align="center">
  <strong>Speak naturally. Record accurately. Coordinate care seamlessly.</strong>
</p>

https://careecho-nico.onrender.com/

CareEcho is a voice-first, multilingual patient care and documentation platform that transforms everyday spoken health updates into structured, confirmed, timestamped records accessible to authorized members of a patient's care team.

Designed especially for elderly individuals, postoperative patients, and people with limited mobility, CareEcho simplifies health reporting through natural speech, multilingual support, and an interconnected care management system.

> **Hackathon Prototype Notice**
>
> CareEcho uses fictional demonstration data and demo role switching. It is not clinically certified, does not diagnose medical conditions, prescribe medications, or replace official hospital medical records or emergency care.

---

## ✨ Key Features

### 1. Voice-First Patient Reporting

CareEcho uses a six-step voice interaction workflow to make health documentation conversational and accessible.

| Step | Function | Description |
|---|---|---|
| 1 | Initiation | Starts with a spoken prompt to the patient. |
| 2 | Live Transcription | Captures speech continuously, with adjustable pause tolerance for elderly or hesitant speakers. |
| 3 | NLP Extraction | Extracts multiple symptoms and observations using a local rule-based parser. |
| 4 | Clarification | Asks a single follow-up question when information is incomplete or ambiguous. |
| 5 | Readback & Confirmation | Reads the interpreted information aloud for patient verification. |
| 6 | Persistent Storage | Saves confirmed records to SQLite with timestamps and audit tracking. |

Patients can respond using voice or buttons:

- **Yes** — Confirm the interpreted information.
- **Change it** — Correct the information.
- **Repeat** — Hear the interpretation again.
- **Cancel** — Discard the current entry.

### 2. Multilingual Communication

CareEcho supports five Indian languages, including regional speech recognition and mixed-language conversations.

| Language | Speech Locale | Support |
|---|---|---|
| English | `en-IN` | Full UI and speech workflow |
| Hindi | `hi-IN` | Full UI and speech workflow |
| Tamil | `ta-IN` | Full UI and speech workflow |
| Marathi | `mr-IN` | Full UI and speech workflow |
| Bengali | `bn-IN` | Full UI and speech workflow |

**Code-switching support:**
- Hinglish (Hindi + English)
- Tanglish (Tamil + English)
- Mixed-language phrases and regional accents on a best-effort basis.

### 3. Seven Interconnected Modules

All seven sections operate using a shared patient record, ensuring that updates remain consistent across the care team.

| Module | Key Capabilities |
|---|---|
| **Patient Journal** | Daily pain, sleep, mood, and symptom reporting through voice or manual entry. Includes audit-tracked corrections. |
| **Medication Tracker** | Fictional prescription schedules, missed-dose reporting, and clinician-only administration verification. |
| **Doctor's Dashboard** | Assigned patient overview, urgent observation flags, longitudinal pain and sleep trends, and clinical history. |
| **Nursing Log** | Blood pressure, heart rate, temperature, SpO₂, shift notes, voice-to-vitals preview and confirmation, and pending missed-dose verification. |
| **Physiotherapy & Recovery** | Exercise tracking, walking steps, assistance levels, rehabilitation milestones, and mobility charts. |
| **Caregiver Portal** | Linked patient updates with access strictly controlled by patient sharing permissions. |
| **Progress & Insights** | Unified chronological timeline, real-data Recharts visualizations, medication adherence summaries, and audit trail. |

### 4. Safety & Urgent Observation Flagging

CareEcho includes configurable demonstration escalation rules to identify potentially urgent observations.

Example triggers include:

- Severe breathing difficulty
- Chest pain
- Loss of consciousness
- Severe bleeding

When a configured trigger is detected, the corresponding record is flagged and assigned clinicians are notified immediately within the prototype workflow.

**Important:** These are illustrative rules, not clinically validated thresholds or medical triage recommendations.

### 5. Privacy, Permissions & Auditability

- Patient-controlled caregiver sharing permissions.
- Role-based access for patients, doctors, nurses, physiotherapists, and caregivers.
- Audit-tracked corrections and record updates.
- Clinician-only verification of medication administration.
- Raw microphone audio is not recorded or stored by CareEcho.
- Persistent SQLite storage for demonstration records.

---

## 🛠️ Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React 18, TypeScript, Vite |
| Styling | Tailwind CSS |
| Icons | Lucide React |
| Data Visualization | Recharts |
| Backend | Node.js 24, Express |
| Database | SQLite (`node:sqlite`, `DatabaseSync`) |
| Speech Recognition | Browser Web Speech API (`SpeechRecognition`) |
| Speech Output | Browser Web Speech API (`SpeechSynthesis`) |
| Deployment | Docker, Docker Compose |

### No Paid API Keys Required

CareEcho is designed to run without paid third-party API keys.

- Speech recognition and speech synthesis use browser-native Web Speech APIs.
- Multilingual text extraction uses a locally implemented rule-based NLP parser.
- Data persistence uses SQLite.
- Manual text-entry alternatives are available when browser speech features are unsupported.

---

## 🏗️ Project Architecture

```text
CareEcho/
│
├── client/                       # React + Vite + Tailwind frontend
│   └── src/
│       ├── components/            # Reusable VoiceAssistantModal
│       ├── i18n/                  # Multilingual translations
│       │   ├── en-IN
│       │   ├── hi-IN
│       │   ├── ta-IN
│       │   ├── mr-IN
│       │   └── bn-IN
│       ├── sections/              # Seven modules + About CareEcho
│       └── utils/                 # Speech recognition and synthesis
│
├── database/                      # SQLite connection, schema, demo seeds
│
├── server/
│   ├── API routes                 # Express API
│   ├── role permissions           # Role-based access control
│   ├── audit logger               # Record change tracking
│   └── nlpExtractor.ts            # Local NLP extraction
│
├── shared/                        # Shared TypeScript domain types
│
├── Dockerfile
├── docker-compose.yml
├── .env.example
└── package.json
```

---

## 🚀 Getting Started

### Option 1: Docker (Recommended)

**Prerequisites:** Docker and Docker Compose.

Clone the repository:

```bash
git clone <YOUR_REPOSITORY_URL>
cd CareEcho
```

Build and launch the application:

```bash
docker compose up --build
```

Open the application:

**http://localhost:3000**

No `.env` configuration or paid API keys are required for the default demonstration setup.

**Persistent Storage:** SQLite records persist across container restarts using the `careecho-data` Docker volume.

Database location inside the container:

```text
/app/data/careecho.db
```

**Health Check:**

```http
GET http://localhost:3000/api/health
```

### Option 2: Local Development

**Prerequisites:**
- Node.js 22.5 or later (tested with Node.js 24/26).
- npm.

Install dependencies:

```bash
npm install
```

Build the application:

```bash
npm run build
```

Start the application:

```bash
npm start
```

Open:

**http://localhost:3000**

For frontend development with Vite hot reload:

```bash
npm run dev
```

The development frontend runs on port `5173`, while the Express API runs on port `3000`.

---

## 👥 Demo Login Credentials

CareEcho includes fictional demonstration accounts for evaluating different user experiences.

| Role | Demo Account | Patient Access |
|---|---|---|
| Patient | Raghavendra Rao (`CE-PAT-1001`) | Own record |
| Patient | Meenakshi Sundaram (`CE-PAT-1002`) | Own record |
| Patient | Subhashini Kulkarni (`CE-PAT-1003`) | Own record |
| Doctor | Dr. Ananya Deshmukh | All 3 demo patients |
| Nurse | Nurse Kavita Nair | All 3 demo patients |
| Physiotherapist | Arjun Menon, PT | All 3 demo patients |
| Family Caregiver | Priya Rao | Only `CE-PAT-1001`, subject to patient-controlled sharing permissions |

### Demo Role Switching

The top navigation bar includes a **Demo Role Switcher**.

Evaluators can switch between demonstration roles at any time to explore different dashboards, permissions, and workflows without needing separate accounts.

---

## 🌐 Browser Compatibility & Speech Limitations

CareEcho uses browser-native speech functionality, so actual recognition support depends on the browser and operating environment.

| Capability | Details |
|---|---|
| Speech Recognition | Best supported in desktop and Android Chrome/Edge |
| Speech Synthesis | Depends on available browser and operating-system voices |
| Regional Accents | Best-effort recognition |
| Elderly Speech Cadence | Adjustable pause tolerance |
| Mixed Languages | Hinglish and Tanglish supported on a best-effort basis |
| Manual Input | Available as a fallback |
| Quick Demo Chips | Available when microphone access is unavailable |

**Reliability fallback:** CareEcho always displays the raw recognized transcript so users can review and manually correct recognition errors before confirmation.

Speech recognition may be unavailable in some browsers, including certain headless environments.

---

## 🔒 Safety, Security & Privacy Limitations

CareEcho is a hackathon prototype. The following limitations must be considered before any real-world deployment.

| Area | Current Prototype Limitation |
|---|---|
| Authentication | Role selection uses a header-based demo account switcher (`x-user-id`). |
| Authorization | Demonstration role permissions are not a substitute for production-grade security. |
| Clinical Validation | Escalation rules are illustrative and have not been clinically validated. |
| Medical Advice | CareEcho does not diagnose, prescribe, or recommend medication dose modifications. |
| Audio Privacy | Raw microphone audio is not recorded or stored by CareEcho. Browser speech services may independently process audio. |
| Patient Data | All pre-seeded patients, prescriptions, and clinical logs are fictional. |
| Deployment | Production deployment requires real authentication, session tokens, HTTPS, and appropriate security controls. |

### Before Real-World Deployment

The following would be necessary:

1. Implement secure authentication and session management.
2. Strengthen server-side authorization and patient data isolation.
3. Review and clinically validate escalation rules with healthcare professionals.
4. Implement production-grade encryption, monitoring, and secure backups.
5. Conduct privacy, security, and regulatory compliance assessments.
6. Validate speech recognition accuracy across languages, accents, and age groups.

---

## 🎯 Project Vision

CareEcho aims to make patient communication more accessible, consistent, and actionable.

By combining voice-first reporting, multilingual accessibility, structured documentation, and coordinated care workflows, it seeks to reduce the friction involved in everyday patient updates while helping authorized care teams maintain a clearer picture of patient recovery.

**CareEcho — Because every patient deserves to be heard.**

---

<p align="center">
  <strong>Built as a hackathon prototype.</strong>
  <br/>
  <sub>Fictional demonstration data only. Not intended for clinical use.</sub>
</p>
