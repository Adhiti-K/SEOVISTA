const r = require('express').Router();
const db = require('../config/db');
const { assertSafeUrl } = require('../services/ssrf');
const { discover, domainOf } = require('../services/discovery');
const { auditUrl } = require('../services/analyzer');
const { compare } = require('../services/compare');
const { generatePrioritizedStrategy } = require('../services/gemini');

const ok = (s, d) => s.json({ success: true, data: d });
const bad = (s, m, c = 400) => s.status(c).json({ success: false, message: m });
const wrap = f => (q, s) => f(q, s).catch(e => { console.error(e.message); bad(s, 'Server error', 500); });
r.param('id', (q, s, n, v) => (/^\d+$/.test(v) ? n() : bad(s, 'Invalid resource ID')));
const site = async (q, id) => (await db.query('SELECT * FROM websites WHERE id=$1 AND user_id=$2', [id, q.user.id])).rows[0];
const discoveryCache = new Map();
const CACHE_TTL_MS = 10 * 60 * 1000;

// Returns status of discovery integrations (SerpAPI & Gemini)
r.get('/competitors/status', (q, s) => {
  const serpKey = process.env.SERPAPI_API_KEY || process.env.SERPAPI_KEY;
  const geminiKey = process.env.GEMINI_API_KEY;
  
  let msg = '';
  if (serpKey && geminiKey) {
    msg = 'Intelligent discovery active: Google SerpAPI + Gemini 6-Category AI Classification & Prioritized Strategy.';
  } else if (serpKey) {
    msg = 'Search discovery active with SerpAPI. (Set GEMINI_API_KEY for 6-category AI classification).';
  } else {
    msg = 'Automatic discovery requires a SerpAPI key (SERPAPI_API_KEY). You can still add competitors manually.';
  }

  ok(s, {
    discovery_configured: !!serpKey,
    gemini_configured: !!geminiKey,
    provider: 'SerpAPI' + (geminiKey ? ' + Google Gemini' : ''),
    message: msg
  });
});

// Get suggestions and tracked competitors for a website
r.get('/websites/:id/competitors', wrap(async (q, s) => {
  if (!await site(q, q.params.id)) return bad(s, 'Not found', 404);
  const [d, c] = await Promise.all([
    db.query(`
      SELECT * FROM competitor_discoveries
      WHERE user_id=$1 AND website_id=$2 AND status='suggested'
      ORDER BY relevance_score DESC, id DESC
    `, [q.user.id, q.params.id]),
    db.query(`
      SELECT * FROM competitors
      WHERE user_id=$1 AND website_id=$2
      ORDER BY id DESC
    `, [q.user.id, q.params.id])
  ]);

  ok(s, {
    suggestions: d.rows,
    saved: c.rows,
    last_discovery: d.rows.reduce((m, x) => !m || x.discovered_at > m ? x.discovered_at : m, null)
  });
}));

// Run intelligent competitor discovery
r.post('/websites/:id/competitors/discover', wrap(async (q, s) => {
  const w = await site(q, q.params.id);
  if (!w) return bad(s, 'Not found', 404);
  
  const serpKey = process.env.SERPAPI_API_KEY || process.env.SERPAPI_KEY;
  const geminiKey = process.env.GEMINI_API_KEY;
  if (!serpKey) return bad(s, 'Automatic discovery requires a SerpAPI key (SERPAPI_API_KEY). Add competitors manually instead.', 503);

  const cacheKey = `${w.url}`;
  const cached = discoveryCache.get(cacheKey);
  let res;
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS && !q.body?.refresh) {
    res = cached.res;
  } else {
    try {
      res = await discover(w.url, serpKey, geminiKey);
      discoveryCache.set(cacheKey, { ts: Date.now(), res });
    } catch (e) {
      return bad(s, 'Discovery failed: ' + (e.response ? 'search provider error' : e.message), 502);
    }
  }

  for (const c of res.candidates) {
    await db.query(`
      INSERT INTO competitor_discoveries(
        user_id, website_id, discovered_domain, discovered_url, competitor_name,
        discovery_source, relevance_reason, relevance_score, classification,
        industry, business_description, seo_strategy, recommendations, business_profile
      ) VALUES($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
      ON CONFLICT(website_id, discovered_domain) DO UPDATE SET
        discovered_at = now(),
        relevance_score = EXCLUDED.relevance_score,
        relevance_reason = EXCLUDED.relevance_reason,
        classification = EXCLUDED.classification,
        industry = EXCLUDED.industry,
        business_description = EXCLUDED.business_description,
        seo_strategy = EXCLUDED.seo_strategy,
        recommendations = EXCLUDED.recommendations,
        business_profile = EXCLUDED.business_profile
      WHERE competitor_discoveries.status = 'suggested'
    `, [
      q.user.id, w.id, c.domain, c.url, c.name,
      c.source, c.reason, c.score, c.classification || 'DIRECT COMPETITOR',
      c.industry || 'General', c.business_description || '', c.seo_strategy || null,
      c.actionable_takeaway ? JSON.stringify({ takeaway: c.actionable_takeaway, type: c.classification }) : null,
      res.business_profile ? JSON.stringify(res.business_profile) : null
    ]);
  }

  ok(s, {
    queries: res.queries,
    found: res.candidates.length,
    business_profile: res.business_profile
  });
}));

// Add discovered suggestion to tracked competitors
r.post('/discoveries/:id/add', wrap(async (q, s) => {
  const d = (await db.query('SELECT * FROM competitor_discoveries WHERE id=$1 AND user_id=$2', [q.params.id, q.user.id])).rows[0];
  if (!d) return bad(s, 'Not found', 404);

  const c = (await db.query(`
    INSERT INTO competitors(
      user_id, website_id, competitor_domain, competitor_url, competitor_name,
      added_source, reason, classification, industry
    )
    VALUES($1, $2, $3, $4, $5, 'automatic', $6, $7, $8)
    ON CONFLICT (website_id, competitor_domain) DO UPDATE SET
      classification = EXCLUDED.classification,
      industry = EXCLUDED.industry
    RETURNING *
  `, [
    q.user.id, d.website_id, d.discovered_domain, d.discovered_url,
    d.competitor_name, d.relevance_reason, d.classification || 'DIRECT COMPETITOR', d.industry || 'General'
  ])).rows[0];

  await db.query("UPDATE competitor_discoveries SET status='added' WHERE id=$1", [d.id]);
  ok(s, c || true);
}));

// Ignore a discovered suggestion
r.post('/discoveries/:id/ignore', wrap(async (q, s) => {
  const x = await db.query("UPDATE competitor_discoveries SET status='ignored' WHERE id=$1 AND user_id=$2 RETURNING id", [q.params.id, q.user.id]);
  x.rowCount ? ok(s, true) : bad(s, 'Not found', 404);
}));

// Manually add a competitor
r.post('/websites/:id/competitors', wrap(async (q, s) => {
  const w = await site(q, q.params.id);
  if (!w) return bad(s, 'Not found', 404);

  let u;
  try {
    u = await assertSafeUrl(q.body.url);
  } catch (e) {
    return bad(s, e.message);
  }
  
  const dom = domainOf(u.href);
  if (dom === domainOf(w.url)) return bad(s, 'That is your own website');

  try {
    ok(s, (await db.query(`
      INSERT INTO competitors(
        user_id, website_id, competitor_domain, competitor_url, competitor_name,
        added_source, classification
      )
      VALUES($1, $2, $3, $4, $5, 'manual', $6) RETURNING *
    `, [q.user.id, w.id, dom, u.href, q.body.name || dom, q.body.classification || 'DIRECT COMPETITOR'])).rows[0]);
  } catch (e) {
    if (e.code === '23505') return bad(s, 'Competitor already saved', 409);
    throw e;
  }
}));

// Remove a tracked competitor
r.delete('/competitors/:id', wrap(async (q, s) => {
  const x = await db.query('DELETE FROM competitors WHERE id=$1 AND user_id=$2', [q.params.id, q.user.id]);
  x.rowCount ? ok(s, true) : bad(s, 'Not found', 404);
}));

// INDIVIDUAL COMPETITOR SEO AUDIT
r.post('/competitors/:id/audit', wrap(async (q, s) => {
  const c = (await db.query('SELECT * FROM competitors WHERE id=$1 AND user_id=$2', [q.params.id, q.user.id])).rows[0];
  if (!c) return bad(s, 'Competitor not found', 404);

  // Validate URL with SSRF protection
  try {
    await assertSafeUrl(c.competitor_url);
  } catch (ssrfErr) {
    return bad(s, 'Security check failed: ' + ssrfErr.message, 400);
  }

  let audit;
  try {
    audit = await auditUrl(c.competitor_url);
  } catch (err) {
    return bad(s, 'Competitor audit failed: ' + err.message, 422);
  }

  // Save in competitor_audits table and update competitors record
  await Promise.all([
    db.query(`
      INSERT INTO competitor_audits(
        competitor_id, website_id, user_id, overall_score,
        category_scores, results, page_context
      ) VALUES($1, $2, $3, $4, $5, $6, $7)
    `, [
      c.id, c.website_id, q.user.id, audit.overall,
      JSON.stringify(audit.categories), JSON.stringify(audit.checks), JSON.stringify(audit.page_context || null)
    ]),
    db.query(`
      UPDATE competitors SET
        latest_score = $1,
        latest_audit = $2,
        last_audited_at = now()
      WHERE id = $3
    `, [audit.overall, JSON.stringify(audit), c.id])
  ]);

  ok(s, {
    competitor_id: c.id,
    name: c.competitor_name,
    domain: c.competitor_domain,
    audit
  });
}));

// Get historical audits for an individual competitor
r.get('/competitors/:id/audits', wrap(async (q, s) => {
  const c = (await db.query('SELECT * FROM competitors WHERE id=$1 AND user_id=$2', [q.params.id, q.user.id])).rows[0];
  if (!c) return bad(s, 'Competitor not found', 404);

  const audits = (await db.query(`
    SELECT id, overall_score, category_scores, created_at
    FROM competitor_audits
    WHERE competitor_id=$1 AND user_id=$2
    ORDER BY created_at DESC
  `, [c.id, q.user.id])).rows;

  ok(s, { competitor: c, audits });
}));

// ADVANCED MULTI-COMPETITOR COMPARISON (Own Website vs 1–5 Competitors)
r.post('/websites/:id/competitors/compare', wrap(async (q, s) => {
  const w = await site(q, q.params.id);
  if (!w) return bad(s, 'Not found', 404);

  const ids = (q.body.competitor_ids || []).slice(0, 5);
  if (!ids.length) return bad(s, 'Select at least one competitor to compare');

  const cs = (await db.query('SELECT * FROM competitors WHERE user_id=$1 AND website_id=$2 AND id=ANY($3::int[])', [q.user.id, w.id, ids])).rows;
  if (!cs.length) return bad(s, 'No matching competitors found', 404);

  let own;
  try {
    own = await auditUrl(w.url);
  } catch (e) {
    return bad(s, 'Could not analyze your website: ' + e.message, 422);
  }

  // Save the latest own-site audit
  const a = (await db.query(`
    INSERT INTO seo_audits(website_id, overall_score, category_scores, results, page_context, audit_status, coverage_pct, extraction_completeness, scoring_breakdown, crawl_limitations, performance_metrics)
    VALUES($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING id
  `, [
    w.id,
    own.overall,
    own.categories,
    JSON.stringify(own.checks),
    JSON.stringify(own.page_context || null),
    own.audit_status || 'COMPLETE AUDIT',
    own.coverage_pct ?? null,
    own.extraction_completeness || 'complete',
    JSON.stringify(own.scoring_breakdown || null),
    JSON.stringify(own.crawl_limitations || []),
    JSON.stringify(own.performance_metrics || null)
  ])).rows[0];

  const results = [];
  for (const c of cs) {
    let d;
    try {
      await assertSafeUrl(c.competitor_url);
      const audited = await auditUrl(c.competitor_url);
      d = {
        ...audited,
        name: c.competitor_name || c.competitor_domain,
        id: c.id,
        classification: c.classification
      };
      // Update competitor table with latest audit
      await db.query(`
        UPDATE competitors SET latest_score=$1, latest_audit=$2, last_audited_at=now() WHERE id=$3
      `, [audited.overall, JSON.stringify(audited), c.id]);
    } catch (e) {
      d = {
        unavailable: true,
        reason: 'Site unreachable, blocked, or failed security check',
        name: c.competitor_name || c.competitor_domain,
        id: c.id,
        classification: c.classification
      };
    }
    results.push(d);
  }

  const cmp = compare(own, results);

  // Generate Prioritized Strategic AI Recommendations with Gemini
  const geminiKey = process.env.GEMINI_API_KEY;
  let aiStrategy = null;
  if (geminiKey) {
    try {
      aiStrategy = await generatePrioritizedStrategy({ ...own, name: w.name }, results, geminiKey);
    } catch (aiErr) {
      console.warn('Gemini prioritized strategy fallback:', aiErr.message);
    }
  }

  for (const d of results) {
    await db.query(`
      INSERT INTO competitor_comparisons(
        user_id, website_id, competitor_id, user_audit_id,
        competitor_audit_data, comparison_results, ai_insights
      ) VALUES($1, $2, $3, $4, $5, $6, $7)
    `, [q.user.id, w.id, d.id, a.id, JSON.stringify(d), JSON.stringify(cmp), aiStrategy ? JSON.stringify(aiStrategy) : null]);
  }

  ok(s, {
    own: {
      name: w.name,
      overall: own.overall,
      categories: own.categories,
      page_context: own.page_context
    },
    competitors: results.map(d => ({
      id: d.id,
      name: d.name,
      classification: d.classification,
      unavailable: !!d.unavailable,
      reason: d.reason,
      overall: d.overall,
      categories: d.categories,
      page_context: d.page_context
    })),
    ai_strategy: aiStrategy,
    ...cmp
  });
}));

module.exports = r;
