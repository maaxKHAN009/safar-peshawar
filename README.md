# Safar Peshawar — Local Experience AI Agent

> **GDG Peshawar BuildSprint 2026 · Category 4: AI Agents for Local Experiences**

Safar Peshawar is a multi-step AI agent that turns a single family or visitor request into two complete, timed, budget-verified itineraries across Peshawar built around local businesses and verified Bogo Liv-style offers. When midday conditions change—such as sudden rain or an early venue closure—Safar locks completed morning stops, recalculates remaining money and time, rebuilds the afternoon with rain-safe low-walking venues, and asks for human approval before committing changes.

---

## Why This Is a True Agent (Not a Chatbot)

| BuildSprint Requirement | How Safar Peshawar Implements It |
| --- | --- |
| **Plans several steps** | Runs a multi-turn Gemini function-calling loop on Google Cloud Agent Platform (Vertex AI): Weather → Venue Search → Offer Audit → Route Travel → Plan A & Plan B Validation → Self-Correction → Human Approval. |
| **Uses 2+ tools / data sources** | Uses **5 real tools** across **4 data sources**: (1) Live Peshawar weather via Open-Meteo API, (2) 24 mock Peshawar local venues with hours & accessibility, (3) 18 mock Bogo Liv-style offers (including expired & weekday-only traps), and (4) Peshawar zone-to-zone travel & rain-traffic matrix. |
| **Adapts based on what it finds** | Automatically rejects expired/wrong-day offers, excludes high-walking venues for elders, self-corrects validation failures, and rebuilds the afternoon halfway through the day when rain hits or a venue closes early. |
| **Shows its steps & reasons** | Live **Agent Trace** tab displays every step, tool name, arguments, output summary, self-correction, and elapsed milliseconds. |
| **Keeps a person in control** | Explicit **Human Approval Gate** pauses before locking Plan A / Plan B offers and pauses again before committing any midday replan. |
| **Stretch Goals** | **Live Peshawar weather** (Open-Meteo, zero API key) + **English, Urdu (اردو), and Pashto (پښتو)** UI & agent responses with RTL layout + browser voice input + installable mobile PWA. |

---

## Architecture & Google Cloud Integration

- **Server-Side Gemini Only (No API Key):** Calls Gemini (`gemini-3.5-flash-lite` with automatic fallback across active Vertex AI global Flash models) through **Google Cloud Agent Platform (Vertex AI)** using `@google/genai` (`vertexai: true`) and Application Default Credentials (ADC), reading `GOOGLE_CLOUD_PROJECT` and `GOOGLE_CLOUD_LOCATION=global`.
- **Single-Container Cloud Run Deployment:** Express + TypeScript backend serves both `/api/*` agent endpoints and the built React + Vite + Leaflet SPA on `process.env.PORT`.
- **Zero Real Customer Data / Zero Scraping:** All 24 Peshawar venues and 18 local offers are original mock data created specifically for BuildSprint 2026.

---

## Deploy to Google Cloud Run

Run from the `safar-peshawar` directory (in Google Cloud Shell or local terminal with `gcloud` installed), replacing `YOUR_PROJECT_ID`:

```bash
gcloud config set project YOUR_PROJECT_ID
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com aiplatform.googleapis.com
gcloud run deploy safar-peshawar --source . --region asia-south1 --allow-unauthenticated \
  --set-env-vars GOOGLE_GENAI_USE_ENTERPRISE=1,GOOGLE_CLOUD_PROJECT=YOUR_PROJECT_ID,GOOGLE_CLOUD_LOCATION=global
```

---

## Category 4 Test Scenario Results

### Official Example A — Family Day Agent
- **Input:** *"A family of five has Rs 8,000 for Saturday in Peshawar. Two are young children, and a grandparent cannot walk far."*
- **Midday Disruption Test:** At **12:45 PM**, after Stops 1 and 2 are completed, heavy rain starts and Stop 3 closes early at **13:00**.

### Automated Verification (`npm test`)

```text
✔ Tool: rejects expired and weekday-only offers accurately
✔ Tool: filters out high-walking and outdoor venues when rain & elder limits apply
✔ Validator: flags budget overrun and early venue closure violations
✔ End-to-End Category 4 Official Scenario: Family of 5 (Rs 8,000) + Midday Rain & Early Closure Replan
4 passed, 0 failed
```

### Observed Scenario Behavior
1. **Initial Plan Comparison (Plan A vs. Plan B):**
   - Verified live Peshawar weather from Open-Meteo (`34.0151°N, 71.5249°E`).
   - Rejected high-walking venues (*Qissa Khwani Heritage Walk*, *Peshawar Zoo*) due to grandparent mobility constraints.
   - Rejected invalid local offers (*50% Off Mega Family Platter* — expired `2026-11-30`; *30% Off Midweek Lunch* — Monday–Thursday only).
   - Generated **Plan A (Saddar Heritage & Family Loop)** and **Plan B (University Town & Hayatabad Comfort Loop)**, both with 4 timed stops strictly under Rs 8,000, showing exact net costs, travel times, and Bogo offer savings, then paused at the Human Approval Gate.
2. **Midday Disruption Replan (12:45 PM — Rain + Early Closure):**
   - Locked Stops 1 & 2 verbatim with exact spent-so-far PKR deducted from the Rs 8,000 ceiling.
   - Detected early closure at 13:00 and rain exposure on outdoor stops.
   - Rebuilt the afternoon exclusively with 100% indoor, low-walking, kid-friendly Peshawar venues and covered door-to-door car transport (+35% rain traffic buffer).
   - Presented a stop-by-stop **Before vs. After Replan Diff** staying within the remaining budget and paused for human approval.
3. **Known Limitations / Notes:**
   - Local venue prices, hours, and Bogo-style offers are mock datasets (not live merchant inventory).
   - Browser Web Speech voice input depends on browser support (Chrome/Edge).

---

## Run Locally

```bash
npm install
npm test
npm run build
# Offline tool-verification preview (without GCP project):
ALLOW_LOCAL_FALLBACK=true npm start
```

---

## Open-Source Attributions

Built during GDG Peshawar BuildSprint 2026 using open-source packages and public APIs:
- [`@google/genai`](https://github.com/googleapis/js-genai) (Apache-2.0) — Google Gen AI / Vertex AI SDK
- [React](https://react.dev/) & [Vite](https://vite.dev/) (MIT)
- [Express](https://expressjs.com/) & [Zod](https://zod.dev/) (MIT)
- [Leaflet](https://leafletjs.com/) (BSD-2-Clause) & [OpenStreetMap](https://www.openstreetmap.org/copyright) tiles
- [Lucide Icons](https://lucide.dev/) (ISC)
- [Open-Meteo Weather API](https://open-meteo.com/) (CC BY 4.0)
