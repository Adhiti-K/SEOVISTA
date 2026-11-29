# API (all under /api, JSON {success,data|message}; all but auth require Bearer token)
POST /auth/register, /auth/login; GET/PATCH /profile; GET /settings/status
GET/POST /websites; GET/PATCH/DELETE /websites/:id
POST /websites/:id/audit; GET /websites/:id/audits; GET /audits?website_id&sort&from&to; GET /audits/:id; GET /audits/compare?a&b; GET /websites/:id/improvement
GET /issues?severity&category&status&website_id&q; PATCH /issues/:id
GET /competitors/status; GET /websites/:id/competitors; POST /websites/:id/competitors (manual); POST /websites/:id/competitors/discover; POST /websites/:id/competitors/compare; POST /discoveries/:id/add|ignore; DELETE /competitors/:id
POST /websites/:id/links/check; GET /websites/:id/links?category&q; POST /links/:id/recheck
GET /keywords?website_id&q; POST /websites/:id/keywords; PATCH/DELETE /keywords/:id
GET /dashboard; GET /dashboard/overview; GET /websites/:id/report.pdf
