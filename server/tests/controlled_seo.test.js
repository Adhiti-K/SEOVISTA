const { parseRobotsTxt, isPathAllowed } = require('../services/robots');
const { analyzeHtml } = require('../services/analyzer');
const { parsePsiPayload } = require('../services/pagespeed');

describe('Controlled Sample Website SEO Fixtures (Task 13)', () => {
  test('Detects missing title, missing description, multiple H1s, missing ALT, canonical issue & generates reproducible score', () => {
    const html = `
      <!doctype html>
      <html>
        <head><meta name="viewport" content="width=device-width, initial-scale=1"></head>
        <body>
          <h1>First Heading</h1>
          <h1>Second Heading</h1>
          <h2>Subheading</h2>
          <p>${'Controlled static page copy for verification. '.repeat(25)}</p>
          <img src="/a.jpg" />
          <img src="/b.jpg" alt="" />
        </body>
      </html>
    `;
    const run1 = analyzeHtml(html, 'https://controlled.example/page', {
      meta: { status: 200, responseTimeMs: 250, byteSize: 2048 }
    });
    const run2 = analyzeHtml(html, 'https://controlled.example/page', {
      meta: { status: 200, responseTimeMs: 4900, byteSize: 2048 }
    });

    expect(run1.checks.find((c) => c.id === 'title').status).toBe('fail');
    expect(run1.checks.find((c) => c.id === 'description').status).toBe('fail');
    expect(run1.checks.find((c) => c.id === 'h1').status).toBe('warn');
    expect(run1.checks.find((c) => c.id === 'alt').status).toBe('fail');
    expect(run1.checks.find((c) => c.id === 'canonical').status).toBe('warn');

    // Reproducibility: volatile RTT fluctuation (250ms vs 4900ms) does not alter deterministic SEO score
    expect(run1.overall).toBe(run2.overall);
    expect(run1.categories).toEqual(run2.categories);
    expect(run1.audit_status).toBe('COMPLETE AUDIT');
  });

  test('RFC 9309 robots.txt parser respects User-agent groups, longest-match Allow/Disallow & SEOVISTA specificity', () => {
    const robotsTxt = `
      User-agent: *
      Disallow: /private/
      Allow: /private/public-doc
      Sitemap: https://site.example/sitemap_index.xml

      User-agent: SEOVISTA
      Disallow: /admin/
      Allow: /
    `;
    const parsed = parseRobotsTxt(robotsTxt);
    expect(parsed.sitemaps).toEqual(['https://site.example/sitemap_index.xml']);

    expect(isPathAllowed('/about', parsed, 'SEOVISTA').allowed).toBe(true);
    expect(isPathAllowed('/admin/panel', parsed, 'SEOVISTA').allowed).toBe(false);
    expect(isPathAllowed('/private/secret', parsed, 'OtherBot').allowed).toBe(false);
    expect(isPathAllowed('/private/public-doc', parsed, 'OtherBot').allowed).toBe(true);

    const denyAll = parseRobotsTxt('User-agent: *\nDisallow: /');
    expect(isPathAllowed('/', denyAll, 'SEOVISTA').allowed).toBe(false);
    expect(isPathAllowed('/', denyAll, 'SEOVISTA').disallowAll).toBe(true);
  });

  test('Restricted Facebook login wall is NOT AUDITABLE and never assigns Image Optimization: 20 or arbitrary overall score', () => {
    const fbLoginHtml = `
      <html>
        <head>
          <title>Facebook - log in or sign up</title>
          <meta name="description" content="Log into Facebook to start sharing and connecting.">
        </head>
        <body>
          <img src="/fb_logo.svg" alt="" />
          <img src="/hero.png" />
          <div>Log in to Facebook. Forgotten password? Create new account.</div>
        </body>
      </html>
    `;
    const res = analyzeHtml(fbLoginHtml, 'https://www.facebook.com/', {
      meta: { status: 200, responseTimeMs: 400, byteSize: 45000 }
    });

    expect(res.audit_status).toBe('NOT AUDITABLE');
    expect(res.overall).toBeNull();
    expect(res.categories.images).toBeNull();
    expect(res.categories.content).toBeNull();
    expect(res.categories.metadata).toBeNull();
    expect(res.extraction_completeness).toBe('blocked');
    expect(res.issues.length).toBe(0);
    expect(res.crawl_limitations.length).toBeGreaterThan(0);
  });

  test('JavaScript-only SPA marks unrendered DOM checks Not Tested and reports PARTIAL/LIMITED status cleanly', () => {
    const jsOnly = `
      <html>
        <head>
          <title>Modern Single Page Web Application Title</title>
          <meta name="description" content="An interactive client-side React single page application built with Vite and TypeScript.">
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <link rel="canonical" href="https://spa.example/">
          <script src="/bundle.js"></script>
        </head>
        <body><div id="root"></div><noscript>Please enable JavaScript to continue.</noscript></body>
      </html>
    `;
    const res = analyzeHtml(jsOnly, 'https://spa.example/', {
      meta: { status: 200, responseTimeMs: 120, byteSize: 1200 }
    });
    expect(['PARTIAL AUDIT', 'LIMITED AUDIT']).toContain(res.audit_status);
    expect(res.extraction_completeness).toBe('minimal');
    expect(res.checks.find((c) => c.id === 'content').status).toBe('na');
    expect(res.checks.find((c) => c.id === 'alt').status).toBe('na');
    expect(res.checks.find((c) => c.id === 'h1').status).toBe('na');
  });

  test('auditUrl enforces robots.txt Disallow, HTTP 403/500 errors, and broken internal/external links + timeouts', async () => {
    jest.resetModules();
    jest.doMock('../services/fetcher', () => ({
      safeGet: jest.fn(async (target) => {
        if (target.endsWith('/robots.txt')) {
          return { status: 200, body: 'User-agent: *\nDisallow: /', finalUrl: target, responseTimeMs: 50, byteSize: 28 };
        }
        throw new Error('SHOULD NOT CRAWL DISALLOWED URL');
      }),
      createPinnedLookup: jest.fn()
    }));
    const { auditUrl } = require('../services/analyzer');
    const blocked = await auditUrl('https://disallowed.example/');
    expect(blocked.audit_status).toBe('NOT AUDITABLE');
    expect(blocked.overall).toBeNull();
    expect(blocked.crawl_limitations[0]).toMatch(/disallowed/i);

    jest.resetModules();
    jest.doMock('../services/fetcher', () => ({
      safeGet: jest.fn(async (target) => {
        if (target.endsWith('/robots.txt')) return { status: 404, body: '', finalUrl: target, responseTimeMs: 40, byteSize: 0 };
        return { status: 500, body: 'Server Error', finalUrl: target, responseTimeMs: 60, byteSize: 12 };
      }),
      createPinnedLookup: jest.fn()
    }));
    const { auditUrl: auditErr } = require('../services/analyzer');
    await expect(auditErr('https://broken500.example/')).rejects.toThrow(/HTTP 500/);

    jest.resetModules();
    jest.doMock('../services/ssrf', () => ({ assertSafeUrl: jest.fn(async (u) => new URL(u)) }));
    jest.doMock('axios', () => ({
      head: jest.fn(async (target) => {
        if (target.includes('internal-404')) return { status: 404, headers: {} };
        if (target.includes('external-410')) return { status: 410, headers: {} };
        if (target.includes('slow-timeout')) {
          const e = new Error('timeout exceeded');
          e.code = 'ECONNABORTED';
          throw e;
        }
        return { status: 200, headers: {} };
      }),
      get: jest.fn()
    }));
    const { checkAll } = require('../services/linkcheck');
    const links = await checkAll([
      { url: 'https://site.example/ok', internal: true },
      { url: 'https://site.example/internal-404', internal: true },
      { url: 'https://other.example/external-410', internal: false },
      { url: 'https://other.example/slow-timeout', internal: false }
    ]);
    expect(links.find((l) => l.url.includes('ok')).category).toBe('working');
    expect(links.find((l) => l.url.includes('internal-404')).category).toBe('confirmed_broken');
    expect(links.find((l) => l.url.includes('external-410')).category).toBe('confirmed_broken');
    expect(links.find((l) => l.url.includes('slow-timeout')).category).toBe('timeout');
  });

  test('PageSpeed Insights parser separates Lighthouse Lab scores from CrUX Field data without fabrication', () => {
    const sample = {
      lighthouseResult: {
        lighthouseVersion: '12.0.0',
        categories: {
          performance: { score: 0.92 },
          accessibility: { score: 0.96 },
          'best-practices': { score: 1.0 },
          seo: { score: 0.91 }
        },
        audits: {
          'first-contentful-paint': { numericValue: 1120 },
          'largest-contentful-paint': { numericValue: 1850 },
          'total-blocking-time': { numericValue: 45 },
          'cumulative-layout-shift': { numericValue: 0.012 },
          'speed-index': { numericValue: 1450 }
        }
      }
    };
    const parsed = parsePsiPayload(sample, 'mobile');
    expect(parsed.lighthouse_lab.performance_score).toBe(92);
    expect(parsed.lighthouse_lab.lcp_ms).toBe(1850);
    expect(parsed.crux_field_data.available).toBe(false);
    expect(parsed.crux_field_data.note).toMatch(/Insufficient real-user CrUX/);
  });
});
