# SEOVISTA (core build)
Setup (Windows, Node 24, PostgreSQL 18):
1. Copy `.env.example` to `.env`, set DATABASE_PASSWORD and a long JWT_SECRET.
2. `npm run install:all`
3. `npm run db:init` (or run `database/schema.sql` in pgAdmin)
4. Terminal A: `npm run server` - Terminal B: `npm run client` -> http://localhost:5173
5. Tests: `npm test`
## Implemented
Auth, website CRUD, audit engine (+robots/sitemap), scoring, issues (filters), competitor discovery (SerpAPI) + manual + comparison, broken-link checker, keywords, audit history/compare, improvement tracking, PDF reports (jsPDF, server-side), dashboard, settings. See docs/.
## Known limitations
Single-page analysis (no JS rendering). Plain CSS is used instead of Tailwind and Lucide. No notification centre or logout token invalidation (JWT is stateless). Broken-link comparison between competitors is not implemented. Link checks cover one page, max 50 links. Not yet run against a live PostgreSQL / SerpAPI.
## Windows commands
copy .env.example .env  |  npm run install:all  |  npm run db:init  |  npm run server  |  npm run client  |  npm test
