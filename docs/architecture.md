# Architecture
React (Vite) -> REST (/api) -> Express routes -> services -> PostgreSQL (pg).
Services: fetcher+ssrf (safe fetching), analyzer, scoring, discovery (SerpAPI), compare, linkcheck, improvement, report (jsPDF).
Scoring weights (server/services/scoring.js): metadata 25, headings 15, images 15, technical 25, links 10, content 10. Not-applicable/unavailable checks are excluded; warning = half credit.
Relevance score (discovery): share of the site's key terms found in a result's title and snippet.
Layout note: routes are grouped in routes/index.js, competitors.js, extra.js (controllers are inlined in route files).
