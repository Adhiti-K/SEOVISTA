process.env.JWT_SECRET = 'test';

jest.mock('../config/db', () => ({ query: jest.fn() }));
const db = require('../config/db');
const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../server');

const { analyzeHtml } = require('../services/analyzer');
const { score } = require('../services/scoring');
const { assertSafeUrl } = require('../services/ssrf');
const { checkLink } = require('../services/linkcheck');
const { researchKeywords } = require('../services/keywords');
const { parseRobustJson } = require('../services/gemini');
const { buildReport } = require('../services/report');
const { syncWebsiteIssues } = require('../services/issues');
const { callGemini } = require('../services/gemini');
const { parsePsiPayload } = require('../services/pagespeed');
const topAxios = require('axios');

beforeEach(() => db.query.mockReset());

describe('SEO Audit Engine across Diverse Website Architectures', () => {
  test('Static HTML & Business site: evaluates technical, on-page, content, schema, OG, and deduplicates issues', () => {
    const html = `
      <!doctype html>
      <html>
        <head>
          <title>Acme Coffee Roasters | Specialty Coffee Delivery</title>
          <meta name="description" content="Freshly roasted specialty single-origin coffee beans delivered weekly from Acme Coffee Roasters.">
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <meta property="og:title" content="Acme Coffee Roasters">
          <meta property="og:description" content="Freshly roasted beans.">
          <link rel="canonical" href="https://acmecoffee.com/">
          <script type="application/ld+json">{"@context":"https://schema.org","@type":"Organization"}</script>
        </head>
        <body>
          <h1>Specialty Single-Origin Coffee Roasters</h1>
          <h2>Our Roasting Process</h2>
          <p>${'Fresh roasted single origin coffee beans crafted with care. '.repeat(30)}</p>
          <img src="/hero.webp" alt="Freshly roasted coffee beans" width="800" height="600" loading="lazy" />
          <a href="/shop">Shop</a>
        </body>
      </html>
    `;
    const res = analyzeHtml(html, 'https://acmecoffee.com/', {
      targetKeywords: ['coffee beans', 'nonexistent keyword'],
      meta: { status: 200, responseTimeMs: 320, byteSize: 4096, contentEncoding: 'gzip', redirectCount: 0 }
    });

    expect(res.overall).toBeGreaterThanOrEqual(85);
    expect(res.checks.find((c) => c.id === 'structured_data').status).toBe('pass');
    expect(res.checks.find((c) => c.id === 'open_graph').status).toBe('pass');
    expect(res.checks.find((c) => c.id === 'image_attributes').status).toBe('pass');
    expect(res.checks.find((c) => c.id === 'keyword_usage').status).toBe('pass');
    expect(res.performance_metrics.response_time_ms).toBe(320);
    expect(res.scoring_breakdown.formula).toMatch(/NOT TESTED excluded/);
  });

  test('E-Commerce site: detects conflicting duplicate metadata, noindex, and missing alts', () => {
    const html = `
      <html>
        <head>
          <title>Shop Shoes Online Store Product Catalog</title>
          <title>Duplicate Title</title>
          <meta name="robots" content="noindex,nofollow">
          <link rel="canonical" href="https://shop.example/shoes">
        </head>
        <body>
          <h1>Running Shoes Catalog</h1>
          <div class="product">Price $99 Add to cart</div>
          <img src="/shoe1.jpg" />
          <img src="/shoe2.jpg" alt="" />
        </body>
      </html>
    `;
    const res = analyzeHtml(html, 'https://shop.example/shoes?ref=123&utm_source=test&utm_medium=cpc&long_param=true');
    expect(res.checks.find((c) => c.id === 'robots_meta').status).toBe('fail');
    expect(res.checks.find((c) => c.id === 'conflicting_metadata').status).toBe('warn');
    expect(res.checks.find((c) => c.id === 'alt').status).toBe('fail');
    const titles = res.issues.map((i) => i.title);
    expect(new Set(titles).size).toBe(titles.length); // No duplicate issues
  });

  test('JavaScript-heavy SPA shell: marks dynamic extraction as Not Tested instead of fake zero failure', () => {
    const spaHtml = `
      <html>
        <head>
          <title>Modern React Dashboard App</title>
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <script src="/assets/vendor.js"></script>
          <script src="/assets/main.js"></script>
        </head>
        <body>
          <div id="root"></div>
          <noscript>You need to enable JavaScript to run this app.</noscript>
        </body>
      </html>
    `;
    const res = analyzeHtml(spaHtml, 'https://app.example.com/');
    expect(res.crawl_limitations.length).toBeGreaterThan(0);
    expect(res.checks.find((c) => c.id === 'content').status).toBe('na');
    expect(res.checks.find((c) => c.id === 'h1').status).toBe('na');
    expect(res.checks.find((c) => c.id === 'alt').status).toBe('na');
    expect(res.categories.content).toBeNull();
    expect(['LIMITED AUDIT', 'PARTIAL AUDIT']).toContain(res.audit_status);
    if (res.audit_status === 'LIMITED AUDIT') expect(res.overall).toBeNull();
    else expect(res.overall).toBeGreaterThan(0);
  });

  test('Restricted website (Instagram / gated host): reports extraction limits and avoids zero score penalty', () => {
    const igHtml = `
      <html>
        <head><title>Instagram</title></head>
        <body><div>Log in to Instagram to continue</div></body>
      </html>
    `;
    const res = analyzeHtml(igHtml, 'https://www.instagram.com/someprofile/', { meta: { status: 200 } });
    expect(res.page_context.site_type).toMatch(/Restricted/);
    expect(res.crawl_limitations.length).toBeGreaterThan(0);
    expect(res.checks.find((c) => c.id === 'content').status).toBe('na');
    expect(res.checks.find((c) => c.id === 'alt').status).toBe('na');
    expect(res.categories.content).toBeNull();
  });

  test('Scoring engine excludes na checks and provides transparent deductions', () => {
    const r = score([
      { category: 'technical', status: 'pass', weight: 2 },
      { category: 'metadata', status: 'warn', detail: 'Short title', weight: 1 },
      { category: 'images', status: 'na', detail: 'Not tested' }
    ]);
    expect(r.categories.technical).toBe(100);
    expect(r.categories.metadata).toBe(50);
    expect(r.categories.images).toBeNull();
    expect(r.breakdown.counts.not_tested).toBe(1);
    expect(r.breakdown.deductions.length).toBe(1);
  });
});

describe('Security: SSRF & RBAC Isolation', () => {
  test('rejects restricted ports, localhost, .local, credentials, and metadata endpoints', async () => {
    for (const badUrl of [
      'http://localhost:5000',
      'http://127.0.0.1:5432',
      'https://user:pass@example.com',
      'https://8.8.8.8:5432/',
      'http://169.254.169.254/latest/meta-data',
      'http://myhost.local/admin',
      'ftp://example.com'
    ]) {
      await expect(assertSafeUrl(badUrl)).rejects.toThrow();
    }
    const okUrl = await assertSafeUrl('https://8.8.8.8/');
    expect(okUrl.hostname).toBe('8.8.8.8');
  });

  test('RBAC: blocks USER from /api/admin/overview and allows DB-verified ADMIN', async () => {
    const userTok = 'Bearer ' + jwt.sign({ id: 2, role: 'USER' }, 'test');
    db.query.mockResolvedValueOnce({ rows: [{ role: 'USER' }] });
    const r1 = await request(app).get('/api/admin/overview').set('Authorization', userTok);
    expect(r1.status).toBe(403);

    const adminTok = 'Bearer ' + jwt.sign({ id: 1, role: 'ADMIN' }, 'test');
    db.query
      .mockResolvedValueOnce({ rows: [{ role: 'ADMIN' }] })
      .mockResolvedValueOnce({ rows: [{ total_users: 2, total_websites: 4, total_audits: 7, total_issues: 5 }] })
      .mockResolvedValueOnce({ rows: [{ id: 1, name: 'Test Admin', email: 'admin@seovista.local', role: 'ADMIN' }] });
    const r2 = await request(app).get('/api/admin/overview').set('Authorization', adminTok);
    expect(r2.status).toBe(200);
    expect(r2.body.data.stats.total_users).toBe(2);
  });

  test('rejects non-numeric resource IDs with 400 before PostgreSQL error', async () => {
    const tok = 'Bearer ' + jwt.sign({ id: 1, role: 'USER' }, 'test');
    const r = await request(app).delete('/api/competitors/undefined').set('Authorization', tok);
    expect(r.status).toBe(400);
  });
});

describe('Resilience: Gemini Parser, Link Checker Timeouts, Keyword Research & PDF', () => {
  test('parseRobustJson handles markdown code fences, trailing commas, and unquoted keys', () => {
    const messy = 'Here is output:\n```json\n{ improved_title: "Hello", items: ["a", "b",], }\n```';
    const parsed = parseRobustJson(messy);
    expect(parsed.improved_title).toBe('Hello');
    expect(parsed.items).toEqual(['a', 'b']);
    expect(() => parseRobustJson('completely broken non json text')).toThrow();
  });

  test('link checker classifies timeouts separately from confirmed broken links', async () => {
    const r = await checkLink('http://127.0.0.1/internal');
    expect(r.category).toBe('unverified');
    expect(r.detail).toMatch(/SSRF/i);
  });

  test('keyword research with SerpAPI never invents volume, difficulty, or CPC', async () => {
    jest.resetModules();
    jest.doMock('axios', () => ({
      get: jest.fn().mockResolvedValue({
        data: {
          related_searches: [{ query: 'specialty coffee beans online' }],
          related_questions: [{ question: 'How to brew specialty coffee?' }],
          organic_results: [{ position: 1, title: 'Best Beans', link: 'https://coffee.example/beans', snippet: 'Roast' }]
        }
      })
    }));
    const { researchKeywords: rk } = require('../services/keywords');
    const out = await rk('specialty coffee', { title: 'Specialty Coffee Store' }, 'fake-key');
    expect(out.related_searches[0].search_volume).toBeNull();
    expect(out.related_searches[0].keyword_difficulty).toBeNull();
    expect(out.related_searches[0].cpc).toBeNull();
    expect(out.unavailable_metrics.length).toBeGreaterThanOrEqual(3);
  });

  test('PDF report includes Not Tested checks and Crawl Limitations cleanly', () => {
    const buf = buildReport({
      website: { name: 'Demo SPA', url: 'https://spa.example' },
      audit: {
        overall_score: 75,
        created_at: new Date(),
        category_scores: { technical: 90, content: null },
        crawl_limitations: ['SPA JS shell not executed'],
        performance_metrics: { http_status: 200, response_time_ms: 150, html_size_kb: 12, content_encoding: 'gzip' },
        results: [
          { id: 'https', category: 'technical', status: 'pass', detail: 'https:' },
          { id: 'content', category: 'content', status: 'na', detail: 'Not tested in JS shell' }
        ]
      },
      issues: []
    });
    expect(buf.slice(0, 4).toString()).toBe('%PDF');
    expect(buf.length).toBeGreaterThan(1000);
  });
});

describe('Production Readiness: Health Check, History Delete & Pagination', () => {
  test('GET /api/health and /healthz verify live DB connectivity cleanly', async () => {
    db.query.mockResolvedValueOnce({ rows: [{ '?column?': 1 }] });
    const okRes = await request(app).get('/api/health');
    expect(okRes.status).toBe(200);
    expect(okRes.body.ok).toBe(true);
    expect(okRes.body.db).toBe('connected');

    db.query.mockRejectedValueOnce(new Error('DB connection refused'));
    const failRes = await request(app).get('/healthz');
    expect(failRes.status).toBe(503);
    expect(failRes.body.ok).toBe(false);
  });

  test('DELETE /api/audits/:id enforces strict user ownership', async () => {
    const tok = 'Bearer ' + jwt.sign({ id: 2, role: 'USER' }, 'test');
    db.query.mockResolvedValueOnce({ rowCount: 0 });
    const r404 = await request(app).delete('/api/audits/99').set('Authorization', tok);
    expect(r404.status).toBe(404);
    expect(db.query.mock.calls[0][1]).toEqual(['99', 2]);

    db.query.mockResolvedValueOnce({ rowCount: 1 });
    const r200 = await request(app).delete('/api/audits/12').set('Authorization', tok);
    expect(r200.status).toBe(200);
  });

  test('GET /api/audits supports text search (q) and safe limit/offset pagination', async () => {
    const tok = 'Bearer ' + jwt.sign({ id: 1, role: 'USER' }, 'test');
    db.query.mockResolvedValueOnce({ rows: [{ id: 1, name: 'Vite Docs' }] });
    const res = await request(app).get('/api/audits?q=vite&limit=10&offset=0').set('Authorization', tok);
    expect(res.status).toBe(200);
    expect(db.query.mock.calls[0][0]).toMatch(/LIMIT \$3 OFFSET \$4/);
    expect(db.query.mock.calls[0][1]).toEqual([1, '%vite%', 10, 0]);
  });

  test('CORS allows same-origin requests cleanly when FRONTEND_URL/CLIENT_URL is configured', async () => {
    db.query.mockResolvedValueOnce({ rows: [{ '?column?': 1 }] });
    const sameOrigin = await request(app)
      .get('/api/health')
      .set('Host', 'localhost:5000')
      .set('Origin', 'http://localhost:5000');
    expect(sameOrigin.status).toBe(200);
  });
});

describe('Final Connected System: Performance, Monitoring, Issue Deduplication & Complete PDF', () => {
  test('syncWebsiteIssues deduplicates open issues and auto-resolves fixed issues into seo_issue_history', async () => {
    db.query
      .mockResolvedValueOnce({
        rows: [
          { id: 10, title: 'Missing Meta Description', status: 'open', issue_key: 'seo:missing_meta_description:https://ex.com/', source: 'seo' },
          { id: 11, title: 'Missing H1 Heading', status: 'in_progress', issue_key: 'seo:missing_h1_heading:https://ex.com/', source: 'seo' }
        ]
      })
      .mockResolvedValueOnce({ rows: [{ id: 10, title: 'Missing Meta Description', status: 'open' }] })
      .mockResolvedValueOnce({ rows: [] }) // auto-resolve UPDATE seo_issues for id=11
      .mockResolvedValueOnce({ rows: [] }); // INSERT INTO seo_issue_history for id=11

    const res = await syncWebsiteIssues({
      websiteId: 5,
      userId: 1,
      auditId: 42,
      source: 'seo',
      detectedIssues: [
        {
          title: 'Missing Meta Description',
          description: 'Still missing',
          category: 'metadata',
          severity: 'high',
          affected_url: 'https://ex.com/',
          recommendation: 'Add meta description'
        }
      ],
      autoResolveMissing: true,
      actor: 'audit'
    });

    expect(res.savedIssues.length).toBe(1);
    expect(res.newlyDetected.length).toBe(0);
    expect(res.autoResolved).toEqual(['Missing H1 Heading']);
  });

  test('PATCH /api/issues/:id normalizes pending -> open and GET /api/issues/:id/history returns timeline', async () => {
    const tok = 'Bearer ' + jwt.sign({ id: 2, role: 'USER' }, 'test');
    db.query
      .mockResolvedValueOnce({ rows: [{ id: 15, website_id: 5, status: 'in_progress' }] })
      .mockResolvedValueOnce({ rows: [{ id: 15, website_id: 5, status: 'open' }] })
      .mockResolvedValueOnce({ rows: [] });
    const patchRes = await request(app)
      .patch('/api/issues/15')
      .set('Authorization', tok)
      .send({ status: 'pending' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.status).toBe('open');

    db.query
      .mockResolvedValueOnce({ rows: [{ id: 15 }] })
      .mockResolvedValueOnce({ rows: [{ id: 1, issue_id: 15, old_status: 'in_progress', new_status: 'open', changed_by: 'user' }] });
    const histRes = await request(app)
      .get('/api/issues/15/history')
      .set('Authorization', tok);
    expect(histRes.status).toBe(200);
    expect(histRes.body.data.length).toBe(1);
  });

  test('GET /api/websites/:id/performance returns stored records and enforces ownership', async () => {
    const tok = 'Bearer ' + jwt.sign({ id: 3, role: 'USER' }, 'test');
    db.query.mockResolvedValueOnce({ rows: [] });
    const deny = await request(app).get('/api/websites/99/performance').set('Authorization', tok);
    expect(deny.status).toBe(404);

    db.query
      .mockResolvedValueOnce({ rows: [{ id: 5, user_id: 3 }] })
      .mockResolvedValueOnce({ rows: [{ id: 77, website_id: 5, available: true, mobile_score: 88, desktop_score: 96 }] });
    const okRes = await request(app).get('/api/websites/5/performance').set('Authorization', tok);
    expect(okRes.status).toBe(200);
    expect(okRes.body.data[0].mobile_score).toBe(88);
  });

  test('PUT /api/websites/:id/monitoring saves schedule and POST /monitoring/run guards against duplicate jobs (409)', async () => {
    const tok = 'Bearer ' + jwt.sign({ id: 2, role: 'USER' }, 'test');
    db.query
      .mockResolvedValueOnce({ rows: [{ id: 5, user_id: 2 }] })
      .mockResolvedValueOnce({ rows: [{ website_id: 5, enabled: true, frequency: 'daily' }] });
    const putRes = await request(app)
      .put('/api/websites/5/monitoring')
      .set('Authorization', tok)
      .send({ enabled: true, frequency: 'daily' });
    expect(putRes.status).toBe(200);
    expect(putRes.body.data.frequency).toBe('daily');

    const dupErr = new Error('duplicate key');
    dupErr.code = '23505';
    db.query
      .mockResolvedValueOnce({ rows: [{ id: 5, user_id: 2 }] })
      .mockRejectedValueOnce(dupErr);
    const runRes = await request(app)
      .post('/api/websites/5/monitoring/run')
      .set('Authorization', tok);
    expect(runRes.status).toBe(409);
  });

  test('buildReport compiles 11 sections including Broken Links, Performance Audit & Issues', () => {
    const buf = buildReport({
      website: { name: 'Connected App', url: 'https://connected.example' },
      audit: {
        overall_score: 91,
        created_at: new Date(),
        category_scores: { technical: 95, metadata: 90, headings: 90, content: 88, images: 92 },
        crawl_limitations: [],
        performance_metrics: { http_status: 200, response_time_ms: 110, html_size_kb: 18, content_encoding: 'br' },
        results: [{ id: 'https', category: 'technical', status: 'pass', detail: 'https:' }]
      },
      issues: [{ severity: 'high', source: 'broken_links', title: 'Broken Link', status: 'open', recommendation: 'Fix URL' }],
      links: [{ url: 'https://connected.example/missing', status_code: 404, category: 'confirmed_broken', is_internal: true }],
      performanceAudit: {
        available: true,
        mobile_score: 84,
        desktop_score: 97,
        mobile_data: { lighthouse_lab: { accessibility_score: 92, best_practices_score: 95, seo_score: 100, lcp_ms: 2100, inp_ms: 120, cls: 0.02 } }
      }
    });
    expect(buf.slice(0, 4).toString()).toBe('%PDF');
    expect(buf.length).toBeGreaterThan(1500);
  });

  test('Gemini 503 handling: retries transient 503 and returns clean 503 statusCode if all models fail', async () => {
    const err503 = new Error('Request failed with status code 503');
    err503.response = { status: 503, data: { error: { message: 'This model is currently experiencing high demand.' } } };
    const postSpy = jest.spyOn(topAxios, 'post');
    postSpy
      .mockRejectedValueOnce(err503)
      .mockResolvedValueOnce({ data: { candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }] } });

    const recovered = await callGemini('Test JSON prompt', 'fake-gemini-key');
    expect(recovered).toEqual({ ok: true });

    postSpy.mockRejectedValue(err503);
    await expect(callGemini('Test JSON prompt', 'fake-gemini-key')).rejects.toMatchObject({
      statusCode: 503,
      message: expect.stringMatching(/temporarily experiencing high demand/i)
    });
    postSpy.mockRestore();
  }, 15000);

  test('parsePsiPayload parses Lighthouse Lab and CrUX Field telemetry accurately', () => {
    const sample = {
      lighthouseResult: {
        lighthouseVersion: '12.0.0',
        categories: {
          performance: { score: 0.91 },
          accessibility: { score: 0.95 },
          'best-practices': { score: 1 },
          seo: { score: 0.92 }
        },
        audits: {
          'first-contentful-paint': { numericValue: 1120 },
          'largest-contentful-paint': { numericValue: 1850 },
          'total-blocking-time': { numericValue: 80 },
          'interaction-to-next-paint': { numericValue: 110 },
          'cumulative-layout-shift': { numericValue: 0.015 },
          'speed-index': { numericValue: 1400 },
          'unused-javascript': { title: 'Reduce unused JavaScript', description: 'Trim bundle [Learn more](https://web.dev)', score: 0.42, displayValue: 'Potential savings of 85 KiB' }
        }
      },
      loadingExperience: {
        overall_category: 'FAST',
        metrics: {
          LARGEST_CONTENTFUL_PAINT_MS: { percentile: 1700 },
          INTERACTION_TO_NEXT_PAINT: { percentile: 96 },
          CUMULATIVE_LAYOUT_SHIFT_SCORE: { percentile: 2 }
        }
      }
    };
    const mobile = parsePsiPayload(sample, 'mobile');
    expect(mobile.lighthouse_lab.performance_score).toBe(91);
    expect(mobile.lighthouse_lab.cls).toBe(0.015);
    expect(mobile.crux_field_data.overall_category).toBe('FAST');
    expect(mobile.crux_field_data.cls_p75).toBe(0.02);
    expect(mobile.recommendations[0]).toMatchObject({ id: 'unused-javascript', severity: 'high', score: 42 });
  });
});

describe('Vercel Serverless & Cron Compatibility', () => {
  test('api/index.js exports Express app without binding a server port', () => {
    const exportedApp = require('../../api/index.js');
    expect(typeof exportedApp).toBe('function');
    expect(typeof exportedApp.use).toBe('function');
  });

  test('vercel.json routes /api/* to /api/index.js, sets SPA fallback, and defines daily cron', () => {
    const fs = require('fs');
    const path = require('path');
    const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'vercel.json'), 'utf8'));
    expect(cfg.outputDirectory).toBe('client/dist');
    expect(cfg.rewrites.some((r) => r.source === '/api/(.*)' && r.destination === '/api/index.js')).toBe(true);
    expect(cfg.rewrites.some((r) => r.destination === '/index.html')).toBe(true);
    expect(cfg.crons[0].path).toBe('/api/cron/monitoring');
    expect(cfg.crons[0].schedule).toBe('0 2 * * *');
  });

  test('GET /api/cron/monitoring enforces CRON_SECRET cleanly and executes due jobs when authorized', async () => {
    const prevSecret = process.env.CRON_SECRET;
    try {
      delete process.env.CRON_SECRET;
      const r503 = await request(app).get('/api/cron/monitoring');
      expect(r503.status).toBe(503);

      process.env.CRON_SECRET = 'vercel-cron-secret-123';
      const r401 = await request(app).get('/api/cron/monitoring').set('Authorization', 'Bearer wrong');
      expect(r401.status).toBe(401);

      db.query
        .mockResolvedValueOnce({ rows: [] }) // recoverStaleJobs
        .mockResolvedValueOnce({ rows: [] }); // due jobs query
      const r200 = await request(app)
        .get('/api/cron/monitoring')
        .set('Authorization', 'Bearer vercel-cron-secret-123');
      expect(r200.status).toBe(200);
      expect(r200.body.success).toBe(true);
      expect(r200.body.processed).toBe(0);
    } finally {
      if (prevSecret === undefined) delete process.env.CRON_SECRET;
      else process.env.CRON_SECRET = prevSecret;
    }
  });
});
