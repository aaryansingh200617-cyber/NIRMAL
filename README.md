# NIRMAL

**Breathe Better. Live Smarter.** — An AI-assisted urban air quality companion built for India and the world, designed for both desktop and mobile devices.

> **Disclaimer:** NIRMAL provides general environmental guidance, not medical advice. No action fully prevents exposure to air pollution.

---

## How the Application Works (Workflow)

```mermaid
flowchart TD
    A["User Opens NIRMAL\n(GPS or City Search)"] --> B{"Location in India?"}

    B -- Yes --> C["🇮🇳 CPCB Real-Time Feed\n(data.gov.in)"]
    B -- No --> D["🌍 OpenAQ v3 Stations\n(api.openaq.org)"]

    C -- "Station found\n(within 25 km)" --> G["Validated AQI & Pollutants"]
    C -- "Unavailable / >25 km" --> D

    D -- "Recent PM station found" --> G
    D -- "No station available" --> E["📡 Open-Meteo CAMS Model\n(Hourly History & Forecast)"]
    E --> G

    G --> H["AQI Standard & Health Engine\n(CPCB / US EPA / EU + Sensitivity Rules)"]

    H --> I["📊 Overview Dashboard\n& Interactive Trend Chart"]
    H --> J["🗺️ All-India & Center-Pin\nPollution Map"]
    H --> K["🏠 Indoor, Planner,\nFamily & My Impact"]
    H --> L["🤖 Floating AI Assistant\n(English / Hindi + Voice)"]
```

### Data Priority Pipeline
1. **CPCB (`data.gov.in`)** — Used first for locations in India (official 0–500 sub-index station readings).
2. **OpenAQ v3 (`api.openaq.org`)** — Used globally and as a fallback in India when no CPCB station is within 25 km.
3. **Open-Meteo (`air-quality-api.open-meteo.com`)** — Provides modelled hourly air quality, 4-day forecasts, and local weather (`temperature`, `humidity`, `wind`) when station readings are unavailable.

Every reading displays its **data source**, **timestamp**, and **AQI standard** (`CPCB`, `US EPA`, or `EU`).

### Source and time transparency

NIRMAL separates **Measured at / Valid at** (the time reported by the upstream provider) from **Retrieved at** (the time the app fetched the snapshot), and classifies reading freshness as **fresh** (≤ 60 min), **ageing** (61 min–3 h), or **stale** (> 3 h or saved-snapshot fallback).

What **"measured at"** means for each provider:
- **CPCB (`data.gov.in`)**: The `last_update` IST timestamp published by the monitoring station's real-time feed (representing the end of the latest 24-hour / 8-hour sub-index aggregation window).
- **OpenAQ v3**: The `datetimeTo.utc` timestamp of the latest hourly sensor measurement used to compute the trailing 24-hour / 8-hour average.
- **Open-Meteo (Copernicus CAMS)**: Not a physical measurement — labelled **"Model estimate for …"** or **"Forecast for …"** using the model's valid hour on a ~45 km grid (~11 km in Europe).
- **Demo / Sample data**: Seeded demonstration values labelled **"Illustrative, not live."**

### Known limitations
- **Grid resolution of model fallback**: When no CPCB or OpenAQ station is within 25 km, Open-Meteo provides a regional model estimate (~45 km grid outside Europe), not a street-level sensor reading.
- **CPCB feed structure**: The `data.gov.in` CPCB feed publishes pre-computed sub-indices (0–500), not raw pollutant concentrations in µg/m³, and requires at least 3 pollutants (including PM2.5 or PM10) to compute an official CPCB AQI.
- **No indoor air sensor**: Indoor Air Optimizer recommendations are based solely on user answers and outdoor air conditions.
- **CORS proxy for browser-direct CPCB**: Without a Supabase backend, browser-direct CPCB requests route through public CORS proxies (`allorigins` / `corsproxy.io`), which may occasionally rate-limit traffic.
- **Medical disclaimer**: General environmental guidance, not medical advice. No action fully prevents exposure.

---

## Key Features

- **Landing Page with Live Preview**: Full-bleed background video (`clean-air.mp4`), fixed floating pill navbar, and a glassmorphic live AQI gauge for New Delhi.
- **Interactive Pollution Map**:
  - **All-India AQI View**: Displays live CPCB stations across India colored by the official AQI category scale.
  - **Center-Pin Lookup**: Drag/pan the map anywhere to drop the center pin and fetch live AQI for that exact area.
- **Interactive Daily Trend Graph**: Color-graded `AreaChart` following the AQI severity scale with hover/tap-to-inspect points, `Past` / `Forecast` filters, and an accessible data table toggle.
- **Floating AI Assistant**: Bottom-right chat button (bottom sheet on mobile, floating card on desktop) supporting English & Hindi, voice input, and live location-aware answers.
- **Personal & Family Tools**:
  - **Indoor Air Optimizer**: Tailored home ventilation and pollution reduction plan.
  - **Daily Planner & Best Times**: Hourly activity and commute suggestions based on forecasts.
  - **Family Protection Center**: Individual sensitivity profiles, emergency smog checklist, and PDF export.
  - **My Impact**: Track lower-emission trips and estimated CO₂ avoided.
- **Mobile-First Responsive UI**: Collapsible sidebar on desktop, slide-over full navigation drawer on mobile (via the 3-lines menu button), and rounded-pill mobile bottom navigation.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4, React Router v7
- **Maps & Charts**: Leaflet / React-Leaflet (`preferCanvas` + `CircleMarker`), Recharts (`AreaChart` / `BarChart`)
- **UI & Utilities**: Radix UI primitives, Lucide React icons, jsPDF (PDF export)
- **Testing**: Vitest (116 unit tests)

---

## Quick Start

Requires **Node.js >= 20.19.0**.

```bash
# 1. Go to the app directory
cd breathewise

# 2. Install dependencies
npm install

# 3. Configure environment variables
cp .env.example .env
```

Add your free API keys to `.env`:

```env
# Required for global OpenAQ station data (https://explore.openaq.org)
VITE_OPENAQ_API_KEY=your_openaq_api_key

# Required for official India CPCB station data (https://data.gov.in)
VITE_DATA_GOV_IN_API_KEY=your_data_gov_in_api_key
```

Start the development server:

```bash
npm run dev
# App runs at http://localhost:5173/
```

---

## Available Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start Vite development server (`http://localhost:5173`) |
| `npm run typecheck` | Run TypeScript compiler check (`tsc --noEmit`) |
| `npm test` | Run Vitest unit test suite (116 tests) |
| `npm run build` | Typecheck and build production bundle into `dist/` |
| `npm run preview` | Preview the production `dist/` build locally |

---

## Project Structure

```text
breathewise/
├── public/
│   ├── clean-air.mp4          # Landing page background video
│   └── nirmal-logo.png        # Transparent NIRMAL logo & favicon
├── src/
│   ├── components/
│   │   ├── ai/AiAssistantFab.tsx   # Floating AI assistant chat window
│   │   ├── charts/TrendChart.tsx   # Interactive colorful AQI/PM area chart
│   │   ├── dashboard/              # AQI gauge, pollutant & weather cards
│   │   ├── layout/AppLayout.tsx    # Responsive sidebar, topbar & mobile nav
│   │   └── map/MapView.tsx         # Leaflet map with center pin & canvas dots
│   ├── pages/
│   │   ├── Landing.tsx        # Video hero, floating navbar & live AQI preview
│   │   ├── Dashboard.tsx      # Overview dashboard
│   │   ├── AirQuality.tsx     # Detailed pollutants, history & PDF report
│   │   ├── MapPage.tsx        # All-India AQI map & center-pin lookup
│   │   ├── Indoor.tsx         # Indoor air questionnaire & plan
│   │   ├── Planner.tsx        # Forecast-aware trip & habit planner
│   │   ├── Family.tsx         # Family profiles & emergency smog checklist
│   │   ├── Impact.tsx         # CO₂ avoided tracker
│   │   └── Settings.tsx       # Preferences, location, export & reset
│   └── services/
│       ├── airQuality.ts      # CPCB → OpenAQ → Open-Meteo priority pipeline
│       └── sources/           # Direct browser & station adapters
├── tests/                     # Vitest unit tests
├── vercel.json                # Vercel SPA & security header config
└── netlify.toml               # Netlify SPA redirect & build config
```

---

## Free Deployment

The project is pre-configured for static SPA hosting (`dist/`):

- **Vercel**: Connect your repo (uses `vercel.json`) → add `VITE_DATA_GOV_IN_API_KEY` and `VITE_OPENAQ_API_KEY` in Environment Variables → Deploy.
- **Netlify**: Connect your repo (uses `netlify.toml`) → add the two `VITE_*` variables → Deploy.
- **Cloudflare Pages**: Build command `npm run build`, output directory `dist` → add the two `VITE_*` variables → Deploy.

---

## Data Attribution

- **CPCB via [data.gov.in](https://www.data.gov.in/)** — Official India real-time station sub-indices
- **[OpenAQ](https://openaq.org/)** — Global air quality station measurements
- **[Open-Meteo](https://open-meteo.com/)** (CC BY 4.0) & **Copernicus CAMS** — Weather and modelled air quality forecasts
- **[OpenStreetMap](https://www.openstreetmap.org/copyright)** — Map tiles and nearby park lookup
