const r = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../config/db');
const auth = require('../middleware/auth');
const { auditUrl } = require('../services/analyzer');
const { assertSafeUrl } = require('../services/ssrf');
const { generateContentImprovements, chatWithSeoAssistant } = require('../services/gemini');
const { syncWebsiteIssues } = require('../services/issues');
const ACTIVE_CRAWLS = new Set();

const ok = (res, data) => res.json({ success: true, data });
const bad = (res, m, c = 400) => res.status(c).json({ success: false, message: m });
const wrap = f => (q, s) => f(q, s).catch(e => { console.error(e.message); bad(s, 'Server error', 500); });
const sign = u => jwt.sign({ id: u.id, role: u.role || 'USER' }, process.env.JWT_SECRET, { expiresIn: '7d' });

function normalizeUrl(parsed) {
  const path = parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/+$/, '');
  return parsed.origin + path + parsed.search;
}

r.post('/auth/register', wrap(async (q, s) => {
  const { name, email, password } = q.body;
  if (!name || !/\S+@\S+\.\S+/.test(email || '') || (password || '').length < 8) {
    return bad(s, 'Name, valid email and 8+ char password required');
  }
  const h = await bcrypt.hash(password, 10);
  try {
    // Public registration always creates a normal USER role; never accepts client-supplied roles
    const x = await db.query(
      "INSERT INTO users(name,email,password_hash,role) VALUES($1,$2,$3,'USER') RETURNING id,name,email,role",
      [name.trim(), email.toLowerCase().trim(), h]
    );
    const user = { id: x.rows[0].id, name: x.rows[0].name, email: x.rows[0].email, role: x.rows[0].role || 'USER' };
    ok(s, { user, token: sign(user) });
  } catch (e) {
    if (e.code === '23505') return bad(s, 'Email already registered', 409);
    throw e;
  }
}));

r.post('/auth/login', wrap(async (q, s) => {
  const x = await db.query('SELECT * FROM users WHERE email=$1', [(q.body.email || '').toLowerCase().trim()]);
  const u = x.rows[0];
  if (!u || !await bcrypt.compare(q.body.password || '', u.password_hash)) {
    return bad(s, 'Invalid credentials', 401);
  }
  const user = { id: u.id, name: u.name, email: u.email, role: u.role || 'USER' };
  ok(s, { user, token: sign(user) });
}));

r.use(auth);
r.param('id', (req, res, next, val) => (/^\d+$/.test(val) ? next() : bad(res, 'Invalid resource ID')));

const own = async (q, id) => (await db.query('SELECT * FROM websites WHERE id=$1 AND user_id=$2', [id, q.user.id])).rows[0];

// Admin-only platform management endpoints
r.get('/admin/overview', auth.requireAdmin, wrap(async (q, s) => {
  const [counts, users] = await Promise.all([
    db.query(`
      SELECT
        (SELECT count(*)::int FROM users) total_users,
        (SELECT count(*)::int FROM websites) total_websites,
        (SELECT count(*)::int FROM seo_audits) total_audits,
        (SELECT count(*)::int FROM seo_issues) total_issues
    `),
    db.query('SELECT id, name, email, role, created_at FROM users ORDER BY id DESC LIMIT 50')
  ]);
  ok(s, { stats: counts.rows[0], users: users.rows });
}));

r.patch('/admin/users/:id/role', auth.requireAdmin, wrap(async (q, s) => {
  const role = q.body.role;
  if (!['USER', 'ADMIN'].includes(role)) return bad(s, 'Invalid role');
  const updated = await db.query(
    'UPDATE users SET role=$1, updated_at=now() WHERE id=$2 RETURNING id, name, email, role',
    [role, q.params.id]
  );
  if (!updated.rows[0]) return bad(s, 'User not found', 404);
  ok(s, updated.rows[0]);
}));

r.get('/websites', wrap(async (q, s) => {
  ok(s, (await db.query(`
    SELECT w.*,
      (SELECT overall_score FROM seo_audits a WHERE a.website_id=w.id ORDER BY created_at DESC LIMIT 1) latest_score,
      (SELECT overall_score FROM seo_audits a WHERE a.website_id=w.id ORDER BY created_at DESC LIMIT 1 OFFSET 1) previous_score
    FROM websites w WHERE user_id=$1 ORDER BY w.id DESC
  `, [q.user.id])).rows);
}));

r.post('/websites', wrap(async (q, s) => {
  let parsed;
  try { parsed = await assertSafeUrl(q.body.url); } catch (e) { return bad(s, e.message); }
  const cleanUrl = normalizeUrl(parsed);
  const existing = await db.query(
    "SELECT id FROM websites WHERE user_id=$1 AND rtrim(lower(url), '/') = rtrim(lower($2), '/')",
    [q.user.id, cleanUrl]
  );
  if (existing.rowCount > 0) return bad(s, 'Website already added', 409);

  try {
    ok(s, (await db.query(
      'INSERT INTO websites(user_id,name,url) VALUES($1,$2,$3) RETURNING *',
      [q.user.id, (q.body.name || '').trim() || cleanUrl, cleanUrl]
    )).rows[0]);
  } catch (e) {
    if (e.code === '23505') return bad(s, 'Website already added', 409);
    throw e;
  }
}));

r.delete('/websites/:id', wrap(async (q, s) => {
  const del = await db.query('DELETE FROM websites WHERE id=$1 AND user_id=$2', [q.params.id, q.user.id]);
  del.rowCount ? ok(s, true) : bad(s, 'Not found', 404);
}));

r.post('/websites/:id/audit', wrap(async (q, s) => {
  const w = await own(q, q.params.id);
  if (!w) return bad(s, 'Not found', 404);

  const lockKey = `${q.user.id}:${w.id}`;
  if (ACTIVE_CRAWLS.has(lockKey)) {
    return bad(s, 'An SEO audit is already in progress for this website', 409);
  }
  ACTIVE_CRAWLS.add(lockKey);

  try {
    const kwRes = await db.query('SELECT keyword FROM keywords WHERE website_id=$1 LIMIT 20', [w.id]).catch(() => null);
    const targetKeywords = (kwRes?.rows || []).map((k) => k.keyword);

    let res;
    try {
      res = await auditUrl(w.url, { targetKeywords });
    } catch (e) {
      return bad(s, 'Audit failed: ' + e.message, 422);
    }

    // Store audit with extracted page_context and transparent scoring breakdown
    const a = (await db.query(`
      INSERT INTO seo_audits(
        website_id, overall_score, category_scores, results, page_context,
        scoring_breakdown, crawl_limitations, performance_metrics,
        audit_status, coverage_pct, extraction_completeness
      )
      VALUES($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING *
    `, [
      w.id,
      res.overall,
      res.categories,
      JSON.stringify(res.checks),
      JSON.stringify(res.page_context || null),
      JSON.stringify(res.scoring_breakdown || null),
      JSON.stringify(res.crawl_limitations || []),
      JSON.stringify(res.performance_metrics || null),
      res.audit_status || 'COMPLETE AUDIT',
      res.coverage_pct ?? null,
      res.extraction_completeness || 'complete'
    ])).rows[0];

    const { savedIssues, newlyDetected, autoResolved } = await syncWebsiteIssues({
      websiteId: w.id,
      userId: q.user.id,
      auditId: a.id,
      source: 'seo',
      detectedIssues: res.issues || [],
      autoResolveMissing: res.audit_status !== 'NOT AUDITABLE',
      actor: 'audit'
    });

    // Fetch previous auditable score to calculate live measured score improvement delta
    const prev = (await db.query(`
      SELECT overall_score FROM seo_audits WHERE website_id=$1 AND id != $2 AND overall_score IS NOT NULL ORDER BY created_at DESC LIMIT 1
    `, [w.id, a.id])).rows[0];

    const delta = prev && a.overall_score != null ? (a.overall_score - prev.overall_score) : null;

    ok(s, {
      audit: a,
      issues: res.issues,
      synced_issues: savedIssues.length,
      auto_resolved: autoResolved,
      newly_detected: newlyDetected,
      page_context: res.page_context,
      scoring_breakdown: res.scoring_breakdown,
      crawl_limitations: res.crawl_limitations,
      performance_metrics: res.performance_metrics,
      audit_status: res.audit_status,
      coverage_pct: res.coverage_pct,
      extraction_completeness: res.extraction_completeness,
      score_change: delta,
      previous_score: prev ? prev.overall_score : null
    });
  } finally {
    ACTIVE_CRAWLS.delete(lockKey);
  }
}));

r.get('/websites/:id/audits', wrap(async (q, s) => {
  if (!await own(q, q.params.id)) return bad(s, 'Not found', 404);
  ok(s, (await db.query('SELECT * FROM seo_audits WHERE website_id=$1 ORDER BY created_at DESC', [q.params.id])).rows);
}));

// AI-POWERED SEO CONTENT OPTIMIZER ENDPOINTS
r.post('/audits/:id/optimize', wrap(async (q, s) => {
  const geminiKey = process.env.GEMINI_API_KEY;
  if (!geminiKey) return bad(s, 'GEMINI_API_KEY is not configured in the server environment', 503);

  // Retrieve audit & website with user ownership check
  const a = (await db.query(`
    SELECT a.*, w.url as website_url, w.user_id FROM seo_audits a
    JOIN websites w ON w.id = a.website_id
    WHERE a.id = $1 AND w.user_id = $2
  `, [q.params.id, q.user.id])).rows[0];

  if (!a) return bad(s, 'Audit not found', 404);

  // Get detected issues for this audit
  const issues = (await db.query('SELECT title, severity, recommendation FROM seo_issues WHERE audit_id=$1', [a.id])).rows;

  let pageContext = a.page_context;
  // If page_context wasn't cached in older audits, re-fetch page safely
  if (!pageContext) {
    try {
      const fresh = await auditUrl(a.website_url);
      pageContext = fresh.page_context;
      await db.query('UPDATE seo_audits SET page_context=$1 WHERE id=$2', [JSON.stringify(pageContext), a.id]);
    } catch (e) {
      return bad(s, 'Could not retrieve page content for optimization: ' + e.message, 422);
    }
  }

  let improvements;
  try {
    improvements = await generateContentImprovements(pageContext, issues, geminiKey);
  } catch (e) {
    return bad(s, 'AI Content optimization failed: ' + e.message, e.statusCode || 502);
  }

  // Update audit record and log into optimization history
  await Promise.all([
    db.query('UPDATE seo_audits SET ai_improvements=$1 WHERE id=$2', [JSON.stringify(improvements), a.id]),
    db.query('INSERT INTO ai_optimizations(user_id, website_id, audit_id, improvements) VALUES($1, $2, $3, $4)', [
      q.user.id, a.website_id, a.id, JSON.stringify(improvements)
    ])
  ]);

  ok(s, {
    audit_id: a.id,
    website_id: a.website_id,
    page_context: pageContext,
    improvements
  });
}));

// Fetch optimization history for a website
r.get('/websites/:id/optimization-history', wrap(async (q, s) => {
  if (!await own(q, q.params.id)) return bad(s, 'Not found', 404);
  const rows = (await db.query(`
    SELECT o.id, o.audit_id, o.created_at, o.improvements, a.overall_score
    FROM ai_optimizations o
    JOIN seo_audits a ON a.id = o.audit_id
    WHERE o.website_id = $1 AND o.user_id = $2
    ORDER BY o.created_at DESC
  `, [q.params.id, q.user.id])).rows;
  ok(s, rows);
}));

// CONVERSATIONAL AI SEO ASSISTANT CHATBOT ENDPOINT
r.post('/chat', wrap(async (q, s) => {
  const geminiKey = process.env.GEMINI_API_KEY;
  if (!geminiKey) return bad(s, 'GEMINI_API_KEY is not configured in the server environment', 503);

  const { message, website_id, history } = q.body;
  if (!message || typeof message !== 'string' || !message.trim()) {
    return bad(s, 'Message string is required');
  }

  // Restrict history size for security and token bounds
  const cleanHistory = Array.isArray(history) ? history.slice(-6) : [];

  let siteContext = { website: null, audit: null, issues: [], competitors: [], keywords: [] };

  if (website_id) {
    const w = await own(q, website_id);
    if (!w) return bad(s, 'Website not found or unauthorized', 404);
    siteContext.website = { id: w.id, name: w.name, url: w.url };

    // Fetch latest audit
    const latestAudit = (await db.query(
      'SELECT id, overall_score, category_scores, created_at FROM seo_audits WHERE website_id=$1 ORDER BY created_at DESC LIMIT 1',
      [w.id]
    )).rows[0];
    siteContext.audit = latestAudit || null;

    if (latestAudit) {
      siteContext.issues = (await db.query(
        'SELECT title, severity, category, recommendation, status FROM seo_issues WHERE audit_id=$1',
        [latestAudit.id]
      )).rows;
    }

    // Fetch competitors & keywords
    const [compRows, kwRows] = await Promise.all([
      db.query('SELECT competitor_name, competitor_domain FROM competitors WHERE website_id=$1 LIMIT 5', [w.id]),
      db.query('SELECT keyword, category FROM keywords WHERE website_id=$1 LIMIT 10', [w.id])
    ]);
    siteContext.competitors = compRows.rows;
    siteContext.keywords = kwRows.rows;
  }

  let reply;
  try {
    reply = await chatWithSeoAssistant(cleanHistory, siteContext, message.trim(), geminiKey);
  } catch (err) {
    return bad(s, 'AI Assistant error: ' + err.message, err.statusCode || 502);
  }

  ok(s, {
    reply,
    website_id: siteContext.website?.id || null,
    has_audit: !!siteContext.audit
  });
}));

r.get('/issues', wrap(async (q, s) => {
  const p = [q.user.id];
  let w = '';
  for (const [k, c] of [['severity', 'i.severity'], ['category', 'i.category'], ['source', 'i.source'], ['website_id', 'i.website_id']]) {
    if (q.query[k]) {
      p.push(q.query[k]);
      w += ` AND ${c}=$${p.length}`;
    }
  }
  if (q.query.status) {
    const st = q.query.status === 'pending' ? 'open' : q.query.status;
    p.push(st);
    w += ` AND i.status=$${p.length}`;
  }
  if (q.query.q) {
    p.push('%' + q.query.q + '%');
    w += ` AND (i.title ILIKE $${p.length} OR i.description ILIKE $${p.length})`;
  }
  const orderBy = q.query.sort === 'priority' ? 'i.priority ASC, i.detected_at DESC' : 'i.detected_at DESC';
  ok(s, (await db.query(`
    SELECT i.*, w.name website_name FROM seo_issues i
    JOIN websites w ON w.id=i.website_id WHERE w.user_id=$1${w}
    ORDER BY ${orderBy}
  `, p)).rows);
}));

r.patch('/issues/:id', wrap(async (q, s) => {
  const rawSt = q.body.status === 'pending' ? 'open' : q.body.status;
  if (!['open', 'in_progress', 'resolved'].includes(rawSt)) return bad(s, 'Invalid status');

  const cur = (await db.query(`
    SELECT i.* FROM seo_issues i JOIN websites w ON w.id=i.website_id
    WHERE i.id=$1 AND w.user_id=$2
  `, [q.params.id, q.user.id])).rows[0];
  if (!cur) return bad(s, 'Not found', 404);

  const updated = (await db.query(`
    UPDATE seo_issues SET status=$1, resolved_at = CASE WHEN $1='resolved' THEN now() ELSE NULL END
    WHERE id=$2 RETURNING *
  `, [rawSt, cur.id])).rows[0];

  if (cur.status !== rawSt) {
    await db.query(`
      INSERT INTO seo_issue_history(issue_id, website_id, user_id, old_status, new_status, changed_by, note)
      VALUES($1, $2, $3, $4, $5, 'user', 'Updated manually by user')
    `, [cur.id, cur.website_id, q.user.id, cur.status, rawSt]).catch(() => {});
  }

  ok(s, updated);
}));

r.get('/issues/:id/history', wrap(async (q, s) => {
  const issue = (await db.query(`
    SELECT i.id FROM seo_issues i JOIN websites w ON w.id=i.website_id WHERE i.id=$1 AND w.user_id=$2
  `, [q.params.id, q.user.id])).rows[0];
  if (!issue) return bad(s, 'Not found', 404);
  const rows = (await db.query(
    'SELECT * FROM seo_issue_history WHERE issue_id=$1 ORDER BY created_at DESC',
    [issue.id]
  )).rows;
  ok(s, rows);
}));

r.get('/dashboard', wrap(async (q, s) => {
  const u = q.user.id;
  const x = await db.query(`
    SELECT
      (SELECT count(*) FROM websites WHERE user_id=$1)::int websites,
      (SELECT count(*) FROM seo_audits a JOIN websites w ON w.id=a.website_id WHERE w.user_id=$1)::int audits,
      (SELECT round(avg(overall_score)) FROM seo_audits a JOIN websites w ON w.id=a.website_id WHERE w.user_id=$1)::int avg_score,
      (SELECT count(*) FROM seo_issues i JOIN websites w ON w.id=i.website_id WHERE w.user_id=$1)::int issues,
      (SELECT count(*) FROM seo_issues i JOIN websites w ON w.id=i.website_id WHERE w.user_id=$1 AND i.status='resolved')::int resolved
  `, [u]);
  ok(s, x.rows[0]);
}));

r.use(require('./competitors'));
r.use(require('./extra'));

module.exports = r;
