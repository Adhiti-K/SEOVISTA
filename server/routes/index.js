const r = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../config/db');
const auth = require('../middleware/auth');
const { auditUrl } = require('../services/analyzer');
const { assertSafeUrl } = require('../services/ssrf');
const { generateContentImprovements, chatWithSeoAssistant } = require('../services/gemini');

const ok = (res, data) => res.json({ success: true, data });
const bad = (res, m, c = 400) => res.status(c).json({ success: false, message: m });
const wrap = f => (q, s) => f(q, s).catch(e => { console.error(e.message); bad(s, 'Server error', 500); });
const sign = u => jwt.sign({ id: u.id }, process.env.JWT_SECRET, { expiresIn: '7d' });

r.post('/auth/register', wrap(async (q, s) => {
  const { name, email, password } = q.body;
  if (!name || !/\S+@\S+\.\S+/.test(email || '') || (password || '').length < 8) {
    return bad(s, 'Name, valid email and 8+ char password required');
  }
  const h = await bcrypt.hash(password, 10);
  try {
    const x = await db.query(
      'INSERT INTO users(name,email,password_hash) VALUES($1,$2,$3) RETURNING id,name,email',
      [name, email.toLowerCase(), h]
    );
    ok(s, { user: x.rows[0], token: sign(x.rows[0]) });
  } catch (e) {
    if (e.code === '23505') return bad(s, 'Email already registered', 409);
    throw e;
  }
}));

r.post('/auth/login', wrap(async (q, s) => {
  const x = await db.query('SELECT * FROM users WHERE email=$1', [(q.body.email || '').toLowerCase()]);
  const u = x.rows[0];
  if (!u || !await bcrypt.compare(q.body.password || '', u.password_hash)) {
    return bad(s, 'Invalid credentials', 401);
  }
  ok(s, { user: { id: u.id, name: u.name, email: u.email }, token: sign(u) });
}));

r.use(auth);

const own = async (q, id) => (await db.query('SELECT * FROM websites WHERE id=$1 AND user_id=$2', [id, q.user.id])).rows[0];

r.get('/websites', wrap(async (q, s) => {
  ok(s, (await db.query(`
    SELECT w.*,
      (SELECT overall_score FROM seo_audits a WHERE a.website_id=w.id ORDER BY created_at DESC LIMIT 1) latest_score,
      (SELECT overall_score FROM seo_audits a WHERE a.website_id=w.id ORDER BY created_at DESC LIMIT 1 OFFSET 1) previous_score
    FROM websites w WHERE user_id=$1 ORDER BY w.id DESC
  `, [q.user.id])).rows);
}));

r.post('/websites', wrap(async (q, s) => {
  try { await assertSafeUrl(q.body.url); } catch (e) { return bad(s, e.message); }
  try {
    ok(s, (await db.query(
      'INSERT INTO websites(user_id,name,url) VALUES($1,$2,$3) RETURNING *',
      [q.user.id, q.body.name || q.body.url, q.body.url]
    )).rows[0]);
  } catch (e) {
    if (e.code === '23505') return bad(s, 'Website already added', 409);
    throw e;
  }
}));

r.delete('/websites/:id', wrap(async (q, s) => {
  await db.query('DELETE FROM websites WHERE id=$1 AND user_id=$2', [q.params.id, q.user.id]);
  ok(s, true);
}));

r.post('/websites/:id/audit', wrap(async (q, s) => {
  const w = await own(q, q.params.id);
  if (!w) return bad(s, 'Not found', 404);
  let res;
  try {
    res = await auditUrl(w.url);
  } catch (e) {
    return bad(s, 'Audit failed: ' + e.message, 422);
  }
  
  // Store audit with extracted page_context
  const a = (await db.query(`
    INSERT INTO seo_audits(website_id, overall_score, category_scores, results, page_context)
    VALUES($1, $2, $3, $4, $5) RETURNING *
  `, [w.id, res.overall, res.categories, JSON.stringify(res.checks), JSON.stringify(res.page_context || null)])).rows[0];

  for (const i of res.issues) {
    await db.query(`
      INSERT INTO seo_issues(audit_id,website_id,title,description,category,severity,affected_url,recommendation)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8)
    `, [a.id, w.id, i.title, i.description, i.category, i.severity, i.affected_url, i.recommendation]);
  }

  // Fetch previous audit to calculate live measured score improvement delta
  const prev = (await db.query(`
    SELECT overall_score FROM seo_audits WHERE website_id=$1 AND id != $2 ORDER BY created_at DESC LIMIT 1
  `, [w.id, a.id])).rows[0];

  ok(s, {
    audit: a,
    issues: res.issues,
    page_context: res.page_context,
    score_change: prev ? (a.overall_score - prev.overall_score) : null,
    previous_score: prev ? prev.overall_score : null
  });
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
    return bad(s, 'AI Content optimization failed: ' + (e.response?.data?.error?.message || e.message), 502);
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
    return bad(s, 'AI Assistant error: ' + (err.response?.data?.error?.message || err.message), 502);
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
  for (const [k, c] of [['severity', 'i.severity'], ['category', 'i.category'], ['status', 'i.status'], ['website_id', 'i.website_id']]) {
    if (q.query[k]) {
      p.push(q.query[k]);
      w += ` AND ${c}=$${p.length}`;
    }
  }
  if (q.query.q) {
    p.push('%' + q.query.q + '%');
    w += ` AND (i.title ILIKE $${p.length} OR i.description ILIKE $${p.length})`;
  }
  ok(s, (await db.query(`
    SELECT i.*, w.name website_name FROM seo_issues i
    JOIN websites w ON w.id=i.website_id WHERE w.user_id=$1${w}
    ORDER BY i.detected_at DESC
  `, p)).rows);
}));

r.patch('/issues/:id', wrap(async (q, s) => {
  if (!['open', 'in_progress', 'resolved'].includes(q.body.status)) return bad(s, 'Invalid status');
  ok(s, (await db.query(`
    UPDATE seo_issues i SET status=$1 FROM websites w
    WHERE i.id=$2 AND w.id=i.website_id AND w.user_id=$3 RETURNING i.*
  `, [q.body.status, q.params.id, q.user.id])).rows[0]);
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
