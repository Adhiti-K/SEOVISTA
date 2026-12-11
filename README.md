# SEOVISTA — AI-Powered SEO Management & Competitor Intelligence SaaS Platform

SEOVISTA is a full-stack multi-user SEO management, technical audit, competitor discovery, broken link checking, and AI content optimization platform powered by React, Express, PostgreSQL, Google Gemini, SerpAPI, and optional Google PageSpeed Insights.

---

## Key Features

- **Multi-User Authentication & RBAC:** Secure registration and login (`bcryptjs` + `JWT`), `USER` default role assignment, `ADMIN` platform endpoints, and strict backend tenant isolation across all entities.
- **Evidence-Based SEO Audit Engine:** Analyzes live HTML (titles, meta descriptions, H1/H2/H3 structure, canonicals, Open Graph, JSON-LD structured data, viewport, indexability, image alt/dimensions/formats, visible word count, internal/external links, and server telemetry).
- **RFC 9309 `robots.txt` Gate & Audit Confidence System:** Evaluates `robots.txt` policies *before* fetching pages, detects auth/anti-bot gates or unrendered JS SPA shells, classifies audits (`COMPLETE AUDIT`, `PARTIAL AUDIT`, `LIMITED AUDIT`, `NOT AUDITABLE`), suppresses arbitrary scores when reliable data is unavailable, and excludes `Not Tested` checks from category denominators.
- **SSRF & Crawler Safety:** Blocks private/loopback/link-local/metadata IPs, restricted ports, credentials in URLs, `.local`/`.internal` hostnames, pins validated DNS IPs against DNS rebinding, and validates every redirect hop.
- **SerpAPI Competitor Discovery & Comparison:** Discovers genuine organic Google search competitors, classifies business relevance via Gemini, supports manual competitors, runs side-by-side audits, and produces prioritized AI strategies without fabricating metrics.
- **Keyword Research:** Tracks target keywords per website and queries live Google Related Searches, People Also Ask, and ranking pages via SerpAPI while marking unavailable metrics (`Volume`, `Difficulty`, `CPC`) transparently.
- **Broken Link Checker:** Concurrently scans up to 50 deduplicated links per page respecting `robots.txt`, separating confirmed broken links (`404`/`410`) from timeouts and bot blocks (`source_page` stored in PostgreSQL), and syncing broken links directly into Issue Management.
- **Website Performance Analysis:** Queries Google PageSpeed Insights API v5 for Mobile & Desktop Lighthouse scores, Core Web Vitals (`LCP`, `INP`, `CLS`, `FCP`, `Speed Index`), Chrome UX Field Data (when available), and stores history in PostgreSQL `performance_audits`.
- **Automated Scheduled SEO Monitoring & Worker:** Per-website Daily/Weekly monitoring schedules backed by `seo_monitoring_settings`, `monitoring_history`, and `monitoring_jobs` duplicate-lock protection (`server/worker.js` for dedicated Render worker deployment, plus in-process fallback).
- **Unified SEO Issue Management:** Tracks issues from SEO Audits, Broken Links, and Performance diagnostics with deduplication, priority ranking (`P1..P4`), status workflows (`Pending`, `In Progress`, `Resolved`), timeline history (`seo_issue_history`), and auto-resolution on clean scans.
- **Google Gemini AI Content Studio & Assistant:** Structured JSON schema generation for SEO titles, meta descriptions, H1/H2s, image alt text, and copy improvements, plus a grounded conversational AI SEO Assistant.
- **SEO History, Score Progress & PDF Reports:** Filterable, searchable, deletable audit history, before/after comparison, and server-side 11-section `jsPDF` report generation combining audit findings, broken links, PageSpeed metrics, issues, AI insights, and competitor comparison.

> **Scope Notice:** SEOVISTA performs internal technical and on-page analysis. It does not claim to predict Google rankings or replace Google Search Console / Google Analytics.

---

## Technology Stack

- **Frontend:** React.js, Vite, Recharts, Lucide React, Axios, React Router DOM, React Hot Toast
- **Backend:** Node.js, Express.js, Helmet, CORS, express-rate-limit, Cheerio, bcryptjs, jsonwebtoken, jsPDF
- **Database:** PostgreSQL (`pg`)
- **External APIs:** Google Gemini API, SerpAPI, Google PageSpeed Insights API v5 (optional)
- **Testing:** Jest, Supertest

---

## Architecture & Folder Structure

```text
SEOVISTA/
├── client/                  # React + Vite frontend
│   ├── public/_redirects    # SPA rewrite fallback for static hosts
│   ├── src/
│   │   ├── components/      # Reusable UI components & ChatWidget
│   │   ├── pages/           # AuthPage, Sites (Websites/Audit), Competitors, Assistant, More
│   │   └── services/api.js  # Axios client (supports VITE_API_URL & /api fallback)
├── database/
│   ├── init.js              # Idempotent DB initializer (supports DATABASE_URL + local PG)
│   └── schema.sql           # Schema + safe incremental migrations + indexes
├── docs/                    # Architecture, API docs & DB schema reference
├── server/
│   ├── config/db.js         # PostgreSQL Pool (supports DATABASE_URL + SSL)
│   ├── middleware/auth.js   # JWT & DB-backed requireAdmin guard
│   ├── routes/              # index.js, competitors.js, extra.js
│   ├── services/            # analyzer, scoring, robots, ssrf, fetcher, linkcheck, discovery, keywords, gemini, pagespeed, report, improvement, compare
│   ├── tests/               # Jest + Supertest unit/integration test suites
│   └── server.js            # Express app, /api/health, CORS, SPA fallback, graceful shutdown
├── .env.example
├── render.yaml              # Render Blueprint (PostgreSQL + Web Service + Static Site)
└── package.json
```

---

## Local Setup & Running

### Prerequisites
- Node.js 18+ (tested on Node 24)
- PostgreSQL 15+ (tested on PostgreSQL 18)

### 1. Install Dependencies
```bash
npm run install:all
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` in the repository root and set your PostgreSQL credentials, a strong `JWT_SECRET`, and API keys:
```env
NODE_ENV=development
PORT=5000
DATABASE_HOST=localhost
DATABASE_PORT=5432
DATABASE_NAME=seovista_db
DATABASE_USER=postgres
DATABASE_PASSWORD=your_postgres_password
JWT_SECRET=your_random_32_plus_char_secret
FRONTEND_URL=http://localhost:5173
GEMINI_API_KEY=your_gemini_key
SERPAPI_API_KEY=your_serpapi_key
PAGESPEED_API_KEY=your_google_pagespeed_key
```

### 3. Initialize Database Schema
```bash
npm run db:init
```

### 4. Start the Application
- **Single-URL Production Mode (`http://localhost:5000`):**
  ```bash
  npm start
  ```
- **Development Mode (Vite `http://localhost:5173` + Express `http://localhost:5000`):**
  ```bash
  # Terminal 1
  npm run server
  # Terminal 2
  npm run client
  ```

---

## Automated Testing

Run the full Jest test suite (unit, auth, RBAC, SSRF, controlled HTML fixtures, broken links, Gemini parser, PDF generation):
```bash
npm test
```
Build the frontend production bundle:
```bash
npm run build
```

---

## Production Deployment Guide (Vercel + Render + Supabase)

SEOVISTA uses a 3-platform production architecture combining **Supabase PostgreSQL**, **Render Web API + Worker** (`render.yaml`), and **Vercel Frontend** (`vercel.json`):

1. **Database (Supabase PostgreSQL):**
   - Managed PostgreSQL database. Use the **Session Pooler URI** (port `5432`, IPv4-compatible) for `DATABASE_URL` and set `DATABASE_SSL=true`.
2. **Backend Web Service (`seovista-api` on Render):**
   - Root Directory: `.` (repo root)
   - Build Command: `npm install --omit=dev && npm --prefix server install --omit=dev`
   - Start Command: `npm run db:init && npm --prefix server start`
   - Health Check Path: `/api/health`
   - Env Vars: `NODE_ENV=production`, `DISABLE_IN_PROCESS_MONITOR=true`, `DATABASE_URL`, `DATABASE_SSL=true`, `JWT_SECRET`, `FRONTEND_URL=https://<your-vercel-domain>.vercel.app`, `GEMINI_API_KEY`, `SERPAPI_API_KEY`, `PAGESPEED_API_KEY`.
3. **Monitoring Background Worker (`seovista-worker` on Render):**
   - Root Directory: `.` (repo root)
   - Build Command: `npm install --omit=dev && npm --prefix server install --omit=dev`
   - Start Command: `npm --prefix server run worker`
   - Polls due daily/weekly schedules safely using `monitoring_jobs` advisory locks without blocking web requests.
4. **Frontend Static Site (Vercel via `vercel.json`):**
   - Build Command: `npm --prefix client run build`
   - Output Directory: `client/dist`
   - Rewrite Rule: `/(.*)` → `/index.html` (`vercel.json` & `client/vercel.json`)
   - Env Vars: `VITE_API_URL=https://<your-seovista-api>.onrender.com`

### Production Deployment Checklist
- [ ] `.env` is excluded by `.gitignore` and never committed to GitHub.
- [ ] `JWT_SECRET` is a strong random secret (not a sample string).
- [ ] Supabase `DATABASE_URL` and `DATABASE_SSL=true` are set on both Render services (`seovista-api`, `seovista-worker`).
- [ ] `FRONTEND_URL` on Render matches the exact HTTPS Vercel URL (`https://<your-app>.vercel.app`).
- [ ] `VITE_API_URL` on Vercel matches the exact HTTPS Render Backend URL (`https://<your-api>.onrender.com`).
- [ ] `GEMINI_API_KEY`, `SERPAPI_API_KEY`, and `PAGESPEED_API_KEY` are configured on Render backend/worker only (never in Vercel).
- [ ] `GET /api/health` on Render returns `200 {"ok":true,"db":"connected"}`.
