# UrbanAQ Assist — Family & Community Winter Smog Copilot

**[Challenge 6] Urban Air Quality Assistant**

- **Live Deployed App:** https://urbanaq-assist.web.app
- **Public Repository:** https://github.com/justinmathew2/UrbanAQAssist

UrbanAQ Assist is a GenAI-powered full-stack web application that helps urban families and respiratory-sensitive households navigate severe winter smog, choose low-emission daily routines, improve indoor air quality on any budget, and understand the direct health and environmental impact of every decision.

---

## 1. Chosen Vertical & Persona

- **Challenge Vertical:** Challenge 6 — Urban Air Quality Assistant
- **Primary Persona:** **Urban Families & Respiratory-Sensitive Households** (households with young children, elderly parents, or asthma/respiratory sensitivity living in winter smog-prone cities).
- **Why This Persona:** During winter thermal inversions, pollutants (`PM2.5`, `PM10`, `NO2`) trap near street level overnight and during morning school/work commutes, while indoor cooking and heating inside sealed apartments create hidden secondary spikes. Families need actionable, hour-by-hour decisions rather than raw AQI numbers.

---

## 2. Approach and Logic

UrbanAQ Assist combines **live atmospheric telemetry**, a **deterministic environmental-health decision engine**, and a **grounded GenAI copilot** so recommendations are transparent, reproducible, and tailored to each household's location, housing, commute, fuel, and budget:

1. **Winter Thermal Inversion Detection (`shared/engine.ts` — `computeInversionRisk`)**
   - Combines wind speed (`km/h`), atmospheric boundary-layer height (`m`), surface temperature (`°C`), and relative humidity (`%`) into a 0–100 inversion trapping risk score (`Low`, `Moderate`, `High`, `Severe`).
   - Scans the 24-hour hourly forecast (`findDispersionWindows`) to identify the **Best 3-Hour Outdoor Dispersion Window** (lowest average `PM2.5`) and **Peak Smog Trap Window** (highest average `PM2.5`).

2. **Context-Aware Daily Routine Optimizer (`buildDailyRoutines`)**
   - Adjusts exposure sensitivity (`0.65x` safe outdoor limit multiplier when children, seniors, or respiratory conditions are present).
   - Schedules school runs, walks, and errands into midday dispersion windows and suggests off-peak transit/carpool + N95/FFP2 shifts during morning/evening inversions.

3. **Indoor Air Quality (IAQ) & Ventilation Engine (`computeVentilationAdvice`, `computePurifierSizing`, `buildIndoorHacks`)**
   - Estimates baseline indoor `PM2.5` from outdoor `PM2.5`, building seal infiltration (`drafty: 0.74`, `standard: 0.52`, `well_sealed: 0.34`), indoor cooking/heating sources, and existing HEPA filtration.
   - Issues an explicit ruling: `KEEP_SEALED`, `BRIEF_PURGE`, or `CROSS_VENTILATE`.
   - Computes room volume (`area * 2.7 m`), required **CADR (`m3/h`)** for 4–5 air changes/hour (ACH), minutes to halve indoor `PM2.5`, and budget-filtered indoor hacks (from zero-cost wet-mopping & damp-towel draft seals to a ~$32 DIY Box-Fan MERV-13 Corsi-Rosenthal purifier).

4. **Direct Impact & Community Multiplier Simulator (`buildSustainableAlternatives`, `computeImpactSummary`)**
   - **Personal Health Impact:** Calculates baseline vs. optimized daily inhaled `PM2.5` dose (`ug/day`), `%` reduction, safe outdoor minutes, and weekly cigarette-equivalents avoided.
   - **Community Emission Impact:** Computes household `CO2e` (`kg/week` & `kg/year`), local `PM2.5` (`g/week`), and `NOx` prevented, plus an interactive **Neighborhood Adoption Slider** (`25–2,000` families) showing block-wide emissions saved and equivalent cars taken off the road.

5. **Grounded GenAI Smog Copilot (`server/genaiService.ts`)**
   - Feeds the exact live telemetry, dispersion windows, household profile, and quantified impact JSON into **Google Gemini (`gemini-2.5-flash`)** when `GEMINI_API_KEY` is configured (or supplied in-session by a user).
   - Automatically falls back to a **context-aware deterministic grounded synthesizer** when no API key is present so the assistant always works reliably out of the box.

---

## 3. How the Solution Works

### Architecture

```text
React + Vite UI (src/)  ──►  Express + TypeScript API (server/)  ──►  Open-Meteo APIs (Geocoding, AQI, Weather)
        │                              │                                        +
        └──── Modular Shared Core ─────┴──► Bounded TTL Cache + Security Guard ──► Gemini 2.5 Flash (Optional)
              (shared/aqi, iaq, impact,                                             or Grounded Fallback
               copilot, cache, constants)
```

### Key Features

- **Location Intelligence:** Search any city worldwide via Open-Meteo Geocoding, use 1-click browser **GPS Geolocation**, or select instant presets (`New Delhi`, `Lahore`, `Beijing`, `Milan`, `Salt Lake City`, `London`), plus a **Simulate Winter Smog** mode to test 200+ AQI thermal-inversion conditions anytime.
- **Interactive Routines & Community Sharing:** Track completed daily low-emission routines in real time and copy a pre-formatted **Neighborhood Smog Alert** tailored to your city's dispersion window.
- **Security & Efficiency:**
  - Zero known npm dependency vulnerabilities (`npm audit` clean with `zod >= 4.6.7`).
  - Strict `zod` schema validation on all API routes, 32 KB JSON payload limit, and `express` `X-Powered-By` disabled.
  - Defensive HTTP headers (`Content-Security-Policy` without `unsafe-inline`, `Strict-Transport-Security`, `Cross-Origin-Opener-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`).
  - Outbound URL host allowlist (SSRF protection), sliding-window IP rate limiter, and prompt-injection filtering with `<user_question>` delimiter isolation.
  - Bounded LRU-TTL in-memory caching (15 min for AQI/weather, 60 min for geocoding) and a static-deploy build mode (`npm run build:static`) that eliminates redundant `/api/*` network probes on Firebase Hosting.
- **Accessibility (WCAG-Aligned):**
  - Skip-to-main-content link, semantic landmarks (`<header>`, `<nav>`, `<main>`, `<aside>`, `<footer>`), `aria-live="polite"` status/log updates, WAI-ARIA arrow-key tab navigation, an expandable **24-Hour Air Quality Data Table**, WCAG 1.4.11 (`>= 3:1`) form control border contrast, and `prefers-reduced-motion` support.
  - Color-blind-safe severity badges paired with explicit level tags (`[Level 1 - Safe]` .. `[Level 6 - Hazardous]`) and icons.
  - Header toggles for **Large Text** and **High Contrast** mode persisted in `localStorage`, plus a React `ErrorBoundary`.

### Local Setup & Running

**Prerequisites:** Node.js `>= 20` and npm.

```bash
# 1. Install dependencies
npm install

# 2. (Optional) Configure Gemini API key for live LLM synthesis
cp .env.example .env

# 3. Run in development (Vite client on :5173 + Express API on :8080)
npm run dev

# 4. Run typecheck, ESLint + jsx-a11y lint, tests, and production build
npm run typecheck
npm run lint
npm test
npm run build
npm start
```

### API Endpoints

- `GET /api/health` — Service health and GenAI configuration status
- `GET /api/presets` — Winter smog preset cities and default household profile
- `GET /api/locations?q=<city>` — Validated city geocoding lookup
- `POST /api/plan` — Computes live/simulated air quality snapshot, routines, IAQ hacks, alternatives, and impact summary
- `POST /api/assistant` — Grounded GenAI / deterministic Q&A anchored in live context

---

## 4. Assumptions Made

1. **Atmospheric & Health Calculations:**
   - Average daily inhalation rate is modeled at `14.5 m3/day` across mixed indoor/outdoor activity.
   - Cigarette-equivalent metric uses the Berkeley Earth approximation (`~319 ug/day` inhaled `PM2.5` ≈ 1 cigarette/day).
   - Commute emission factors reflect standard urban fleet averages (`0.192 kg CO2e/km` petrol car, `0.095 kg/km` fuel two-wheeler, `0.048 kg/km` public transit).
2. **Indoor Infiltration & Purifier Modeling:**
   - Indoor `PM2.5` estimates assume standard ceiling height of `2.7 m` and simplified steady-state infiltration ratios calibrated by window seal tier (`drafty`, `standard`, `well_sealed`) plus internal cooking/heating increments.
3. **Telemetry & Offline Resilience:**
   - Live data is sourced from Open-Meteo's free public Air Quality and Forecast APIs without requiring user API keys. If an upstream API is unreachable or *Simulate Winter Smog* is enabled, the service generates a physically plausible 24-hour winter thermal-inversion diurnal curve.
4. **Medical Disclaimer:**
   - Guidance and exposure estimates are provided for educational and environmental-planning purposes and do not substitute for clinical medical advice.
