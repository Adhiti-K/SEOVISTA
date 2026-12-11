const cheerio = require('cheerio');
const { safeGet } = require('./fetcher');
const { score } = require('./scoring');
const { parseRobotsTxt, isPathAllowed } = require('./robots');

const REC = {
  title: [
    'Missing or poorly sized title',
    'Titles are the primary headline search engines show in search results.',
    'Write a unique, descriptive 30-60 character <title> targeting your core topic.',
    'high'
  ],
  description: [
    'Missing or poorly sized meta description',
    'Meta descriptions summarize page content and encourage click-throughs.',
    'Add a clear 70-160 character <meta name="description"> summarizing the page.',
    'medium'
  ],
  h1: [
    'H1 heading issue',
    'A single descriptive H1 clarifies the primary topic for users and crawlers.',
    'Ensure the page contains exactly one descriptive <h1> heading.',
    'high'
  ],
  headings_hierarchy: [
    'Weak heading hierarchy or duplicate headings',
    'Structured H2/H3 subheadings help users and search engines parse long content.',
    'Organize sections with descriptive, non-duplicate H2 and H3 subheadings.',
    'low'
  ],
  alt: [
    'Images missing descriptive alt text',
    'Alt text supports screen-reader accessibility and Google Image indexing.',
    'Add concise, descriptive alt text for meaningful images (use alt="" only for decorative icons).',
    'medium'
  ],
  image_attributes: [
    'Images lack dimensions, lazy-loading, or modern formats',
    'Missing width/height increases layout shift; unoptimized assets slow page loads.',
    'Specify width/height attributes, use loading="lazy" below the fold, and prefer WebP/AVIF.',
    'low'
  ],
  https: [
    'Site not served over HTTPS',
    'HTTPS encrypts user traffic and is a confirmed trust and ranking signal.',
    'Serve all pages over HTTPS with automatic HTTP-to-HTTPS redirection.',
    'critical'
  ],
  viewport: [
    'Missing mobile viewport meta tag',
    'Without a responsive viewport tag, mobile devices render desktop widths poorly.',
    'Add <meta name="viewport" content="width=device-width, initial-scale=1"> inside <head>.',
    'high'
  ],
  canonical: [
    'Missing or invalid canonical URL',
    'Canonical tags consolidate duplicate or parameterized URLs into one preferred page.',
    'Add <link rel="canonical" href="..."> pointing to the preferred URL.',
    'low'
  ],
  robots_meta: [
    'Page blocks search engine indexing',
    'A noindex directive prevents search engines from including this page in results.',
    'Remove noindex from meta robots or X-Robots-Tag if this page should rank in search.',
    'critical'
  ],
  structured_data: [
    'No Schema.org structured data detected',
    'JSON-LD Schema helps search engines understand entities and unlock rich snippets.',
    'Add valid application/ld+json Schema markup (e.g. Organization, Article, Product).',
    'low'
  ],
  conflicting_metadata: [
    'Duplicate or conflicting metadata tags',
    'Multiple <title> or meta description tags create ambiguity for crawlers.',
    'Keep only one <title>, one meta description, and consistent canonical/index directives.',
    'medium'
  ],
  open_graph: [
    'Incomplete Open Graph social metadata',
    'Open Graph tags control link previews when pages are shared externally.',
    'Add og:title, og:description, and og:image meta tags inside <head>.',
    'low'
  ],
  url_structure: [
    'Non-optimal URL structure',
    'Excessive query strings or underscores make URLs harder to read and share.',
    'Prefer clean, lowercase, hyphen-separated descriptive URL paths.',
    'low'
  ],
  redirects: [
    'Multiple redirect hops detected',
    'Redirect chains add network latency and dilute crawl efficiency.',
    'Update links and server rules so URLs resolve directly in 0-1 redirect hop.',
    'medium'
  ],
  content: [
    'Thin or repetitive page copy',
    'Pages with very little extractable text or heavy phrase repetition struggle to satisfy intent.',
    'Expand with clear, original copy (300+ words) addressing visitor questions directly.',
    'medium'
  ],
  links: [
    'Empty or invalid anchor hrefs detected',
    'Anchors with #, empty href, or javascript: fail crawl discovery and accessibility.',
    'Replace empty or javascript: anchors with valid URLs or semantic <button> elements.',
    'low'
  ],
  performance_server: [
    'Excessively large initial HTML payload',
    'Very large server HTML responses slow initial parsing for users and crawlers.',
    'Trim inline payloads, enable gzip/Brotli compression, and defer heavy inline assets.',
    'medium'
  ],
  robots_txt: [
    'robots.txt missing or blocks crawling',
    'robots.txt communicates crawl permissions and sitemap locations to search engines.',
    'Ensure /robots.txt is accessible (HTTP 200) and allows search bots on public pages.',
    'low'
  ],
  sitemap: [
    'XML sitemap not detected',
    'An XML sitemap accelerates URL discovery across your site.',
    'Publish an accessible /sitemap.xml and declare its URL inside robots.txt.',
    'low'
  ]
};

const KNOWN_GATED_HOSTS = [
  'facebook.com',
  'instagram.com',
  'linkedin.com',
  'tiktok.com',
  'x.com',
  'twitter.com',
  'pinterest.com'
];

/**
 * Classifies website type and identifies whether extraction was blocked/incomplete
 * (authentication gate, bot challenge, or client-side JavaScript SPA shell).
 */
function detectCrawlContext($, rawBodyText, pageUrl, meta = {}) {
  const limitations = [];
  let hostname = '';
  try {
    hostname = new URL(pageUrl).hostname.replace(/^www\./, '').toLowerCase();
  } catch { /* ignore */ }

  const scriptCount = $('script[src]').length;
  const inlineScriptLen = $('script:not([src])').text().length;
  const wordCount = rawBodyText.split(/\s+/).filter(Boolean).length;
  const htmlLower = (meta.rawHtml || '').toLowerCase();
  const titleLower = $('title').first().text().trim().toLowerCase();
  const noscriptText = $('noscript').text().toLowerCase();

  const isSpaMount =
    ($('#root').length > 0 && $('#root').text().trim().length < 40) ||
    ($('#app').length > 0 && $('#app').text().trim().length < 40) ||
    ($('#__next').length > 0 && $('#__next').text().trim().length < 40) ||
    $('[data-reactroot]').length > 0;

  const hasEnableJsPrompt =
    /enable javascript|you need to enable javascript|javascript is disabled/i.test(noscriptText + ' ' + rawBodyText);

  const isKnownSocial = KNOWN_GATED_HOSTS.some((d) => hostname === d || hostname.endsWith('.' + d));
  const hasAuthGateCopy = /log in|sign up|create new account|forgotten password|join today/i.test(
    titleLower + ' ' + rawBodyText.slice(0, 600)
  );
  const hasChallengeWall =
    [401, 403, 429].includes(meta.status) ||
    /verify you are human|cf-browser-verification|captcha|access denied|attention required/i.test(
      titleLower + ' ' + rawBodyText.slice(0, 600)
    );

  const isGated = hasChallengeWall || (isKnownSocial && (wordCount < 200 || hasAuthGateCopy));
  const isSpaIncomplete = !isGated && (isSpaMount || hasEnableJsPrompt) && scriptCount >= 1 && wordCount < 50;

  let siteType = 'Static / Server-Rendered HTML';
  if (isGated) {
    siteType = 'Restricted / Social Auth-Gated / Bot-Protected Site';
    limitations.push(
      'Target page returned a social platform authentication wall, dynamic restricted shell, or anti-bot gate; page content, headings, links, and login-screen icons cannot represent public SEO health and are marked Not Tested.'
    );
  } else if (isSpaIncomplete) {
    siteType = 'JavaScript-Rendered SPA Shell';
    limitations.push(
      'Detected a client-side JavaScript application shell with minimal static HTML; dynamic DOM copy, headings, images, and links require browser execution and are marked Not Tested.'
    );
  } else if ($('#__next').length > 0 || scriptCount >= 6 || inlineScriptLen > 15000) {
    siteType = 'Hybrid / JavaScript-Enhanced Site';
  } else if (/product|cart|checkout|add to cart|price/i.test(htmlLower.slice(0, 25000))) {
    siteType = 'E-Commerce / Catalog Page';
  }

  return {
    siteType,
    isGated,
    isSpaIncomplete,
    incompleteExtraction: isGated || isSpaIncomplete,
    scriptCount,
    limitations
  };
}

function finalizeConfidence(checks, crawlCtx, robotsDisallowAll = false) {
  const s = score(checks);
  const { coverage_pct, counts } = s.breakdown;

  let extraction_completeness = 'complete';
  if (crawlCtx.isGated || robotsDisallowAll) extraction_completeness = 'blocked';
  else if (crawlCtx.isSpaIncomplete) extraction_completeness = 'minimal';
  else if (counts.not_tested > 0) extraction_completeness = 'partial';

  let audit_status = 'COMPLETE AUDIT';
  if (crawlCtx.isGated || robotsDisallowAll || coverage_pct < 35) {
    audit_status = 'NOT AUDITABLE';
  } else if (coverage_pct < 55) {
    audit_status = 'LIMITED AUDIT';
  } else if (crawlCtx.isSpaIncomplete || coverage_pct < 85) {
    audit_status = 'PARTIAL AUDIT';
  }

  const suppressOverallScore = audit_status === 'NOT AUDITABLE' || audit_status === 'LIMITED AUDIT';
  const overall = suppressOverallScore ? null : s.overall;
  const categories = crawlCtx.isGated || robotsDisallowAll
    ? { metadata: null, headings: null, images: null, technical: null, links: null, content: null }
    : s.categories;

  return {
    audit_status,
    coverage_pct,
    extraction_completeness,
    overall,
    categories,
    scoring_breakdown: {
      ...s.breakdown,
      audit_status,
      extraction_completeness,
      score_suppressed: suppressOverallScore
    }
  };
}

function analyzeHtml(html, pageUrl, options = {}) {
  const meta = options.meta || {};
  const targetKeywords = Array.isArray(options.targetKeywords) ? options.targetKeywords : [];
  const $ = cheerio.load(html);
  const checks = [];
  const add = (id, category, status, detail, type = 'fact', weight = 1, evidence = null) =>
    checks.push({ id, category, status, detail, type, weight, evidence: evidence || detail });

  // Non-destructive copy extraction on clone
  const $textDom = cheerio.load(html);
  $textDom('script,style,noscript,nav,footer').remove();
  const rawBodyText = $textDom('body').text().replace(/\s+/g, ' ').trim();
  const wordsArr = rawBodyText.split(/\s+/).filter(Boolean);
  const words = wordsArr.length;

  const crawlCtx = detectCrawlContext($, rawBodyText, pageUrl, { ...meta, rawHtml: html });

  const u = new URL(pageUrl);
  const titleEls = $('title');
  const title = titleEls.first().text().trim();
  const descEls = $('meta[name="description" i]');
  const desc = (descEls.first().attr('content') || '').trim();
  const h1Els = $('h1').map((_, e) => $(e).text().trim()).get().filter(Boolean);
  const h2Els = $('h2').map((_, e) => $(e).text().trim()).get().filter(Boolean).slice(0, 10);
  const h3Els = $('h3').map((_, e) => $(e).text().trim()).get().filter(Boolean).slice(0, 10);
  const imgs = $('img');

  if (crawlCtx.isGated) {
    // Restricted social/login wall or anti-bot gate: DO NOT grade login-screen markup or tiny icons!
    add('https', 'technical', u.protocol === 'https:' ? 'pass' : 'fail', u.protocol, 'fact', 2, `Protocol: ${u.protocol}`);
    add('redirects', 'technical', Number(meta.redirectCount || 0) <= 1 ? 'pass' : 'warn', `${meta.redirectCount || 0} redirect hop(s)`, 'fact', 1);
    for (const [id, cat, wt] of [
      ['title', 'metadata', 2],
      ['description', 'metadata', 1.5],
      ['open_graph', 'metadata', 1],
      ['url_structure', 'metadata', 1],
      ['h1', 'headings', 1.5],
      ['headings_hierarchy', 'headings', 1],
      ['alt', 'images', 1.5],
      ['image_attributes', 'images', 1],
      ['viewport', 'technical', 1.5],
      ['canonical', 'technical', 1],
      ['robots_meta', 'technical', 1],
      ['structured_data', 'technical', 1],
      ['conflicting_metadata', 'technical', 1],
      ['performance_server', 'technical', 0.5],
      ['robots_txt', 'technical', 1],
      ['sitemap', 'technical', 1],
      ['links', 'links', 1],
      ['content', 'content', 1]
    ]) {
      add(id, cat, 'na', 'Not Tested (blocked by authentication/anti-bot gate)', 'unavailable', wt, 'Page returned restricted login/bot gate shell');
    }

    const conf = finalizeConfidence(checks, crawlCtx, false);
    return {
      checks,
      issues: [],
      ...conf,
      crawl_limitations: crawlCtx.limitations,
      performance_metrics: {
        measured_scope: 'Server-side HTTP telemetry only (page behind restricted shell)',
        http_status: meta.status || null,
        response_time_ms: meta.responseTimeMs || null,
        html_size_kb: Math.round(((meta.byteSize || Buffer.byteLength(html, 'utf8')) / 1024) * 10) / 10,
        content_encoding: meta.contentEncoding || 'unspecified',
        redirect_count: Number(meta.redirectCount || 0)
      },
      page_context: {
        title: title || '',
        description: desc || '',
        h1_list: [],
        h2_list: [],
        word_count: 0,
        body_sample: '',
        missing_alt_images: [],
        url: pageUrl,
        site_type: crawlCtx.siteType,
        crawl_limitations: crawlCtx.limitations
      }
    };
  }

  // Standard or SPA-shell evaluation with strict Not Tested guarding
  add(
    'title',
    'metadata',
    !title ? 'fail' : title.length < 30 || title.length > 60 ? 'warn' : 'pass',
    title ? `Length ${title.length} chars` : 'Missing <title> (0 chars)',
    'fact',
    2,
    title ? `<title>${title.slice(0, 70)}</title>` : 'No <title> element in <head>'
  );

  add(
    'description',
    'metadata',
    !desc ? (crawlCtx.isSpaIncomplete ? 'na' : 'fail') : desc.length < 70 || desc.length > 160 ? 'warn' : 'pass',
    desc ? `Length ${desc.length} chars` : (crawlCtx.isSpaIncomplete ? 'Unavailable in client shell' : 'Missing meta description'),
    crawlCtx.isSpaIncomplete && !desc ? 'unavailable' : 'fact',
    1.5,
    desc ? `content="${desc.slice(0, 90)}" (${desc.length} chars)` : 'No <meta name="description"> tag found'
  );

  const ogTitle = ($('meta[property="og:title" i]').attr('content') || '').trim();
  const ogDesc = ($('meta[property="og:description" i]').attr('content') || '').trim();
  const ogImage = ($('meta[property="og:image" i]').attr('content') || '').trim();
  const ogCount = [ogTitle, ogDesc, ogImage].filter(Boolean).length;
  add(
    'open_graph',
    'metadata',
    ogCount >= 2 ? 'pass' : 'warn',
    `${ogCount}/3 core Open Graph tags (og:title, og:description, og:image)`,
    'fact',
    1,
    `og:title=${Boolean(ogTitle)}, og:description=${Boolean(ogDesc)}, og:image=${Boolean(ogImage)}`
  );

  const pathClean = u.pathname === u.pathname.toLowerCase() && !u.pathname.includes('_') && u.search.length <= 40;
  add(
    'url_structure',
    'metadata',
    pathClean ? 'pass' : 'warn',
    pathClean ? `Clean URL (${u.pathname || '/'})` : `Complex URL path/query (${(u.pathname + u.search).slice(0, 60)})`,
    'fact',
    1,
    `Path: ${u.pathname || '/'}, query length: ${u.search.length}`
  );

  const robotsMeta = ($('meta[name="robots" i]').attr('content') || '').toLowerCase();
  const xRobots = (meta.xRobotsTag || '').toLowerCase();
  const hasNoindex = robotsMeta.includes('noindex') || xRobots.includes('noindex');
  const canonicalHref = ($('link[rel="canonical" i]').attr('href') || '').trim();
  const conflictingMeta = titleEls.length > 1 || descEls.length > 1 || (hasNoindex && !!canonicalHref);

  add(
    'conflicting_metadata',
    'technical',
    conflictingMeta ? 'warn' : 'pass',
    conflictingMeta
      ? `Titles: ${titleEls.length}, Descriptions: ${descEls.length}${hasNoindex && canonicalHref ? ', canonical paired with noindex' : ''}`
      : 'Single title/description and consistent index signals',
    'fact',
    1,
    `<title> count=${titleEls.length}, meta description count=${descEls.length}`
  );

  // Headings
  const h1 = h1Els.length;
  if (h1 === 0 && crawlCtx.isSpaIncomplete) {
    add('h1', 'headings', 'na', '0 H1 extracted (JS shell — marked Not Tested)', 'unavailable', 1.5, 'SPA mount without server HTML headings');
  } else {
    add('h1', 'headings', h1 === 1 ? 'pass' : h1 === 0 ? 'fail' : 'warn', `${h1} H1 tag(s)`, 'fact', 1.5, h1Els.length ? `H1: "${h1Els[0].slice(0, 70)}"` : 'No non-empty <h1> found');
  }

  const allHeadings = [...h1Els, ...h2Els, ...h3Els];
  const uniqueHeadings = new Set(allHeadings.map((h) => h.toLowerCase()));
  const dupHeadings = allHeadings.length - uniqueHeadings.size;
  if (crawlCtx.isSpaIncomplete && allHeadings.length === 0) {
    add('headings_hierarchy', 'headings', 'na', 'Unavailable due to JS SPA shell', 'unavailable', 1);
  } else {
    const hierarchyOk = h2Els.length > 0 && dupHeadings === 0;
    add('headings_hierarchy', 'headings', hierarchyOk ? 'pass' : 'warn', `H2: ${h2Els.length}, H3: ${h3Els.length}, duplicates: ${dupHeadings}`, 'fact', 1, `H1=${h1}, H2=${h2Els.length}, H3=${h3Els.length}`);
  }

  // Images
  const missingAltImgs = [];
  let emptyAltCount = 0;
  let missingDimCount = 0;
  let lazyCount = 0;
  let modernFormatCount = 0;

  imgs.each((_, e) => {
    const rawAlt = $(e).attr('alt');
    const alt = (rawAlt || '').trim();
    const src = ($(e).attr('src') || $(e).attr('data-src') || '').trim();
    const loading = ($(e).attr('loading') || '').toLowerCase();
    const hasDims = Boolean($(e).attr('width') && $(e).attr('height'));

    if (!hasDims) missingDimCount++;
    if (loading === 'lazy') lazyCount++;
    if (/\.(webp|avif|svg)(\?|$)/i.test(src) || /^data:image\/(svg|webp)/i.test(src)) modernFormatCount++;

    if (rawAlt === undefined) {
      let filename = '';
      try { filename = src.split('/').pop().split('?')[0]; } catch { filename = src; }
      const parentText = $(e).parent().text().replace(/\s+/g, ' ').trim().slice(0, 80);
      missingAltImgs.push({ src: src.slice(0, 150), filename: filename.slice(0, 50) || 'image', context: parentText || null });
    } else if (!alt) {
      emptyAltCount++;
      missingAltImgs.push({ src: src.slice(0, 150), filename: 'empty-alt', context: 'Empty alt="" attribute' });
    }
  });

  if (!imgs.length || crawlCtx.isSpaIncomplete) {
    add('alt', 'images', 'na', crawlCtx.isSpaIncomplete ? 'Not Tested in client-side JS shell' : 'No images on page', 'unavailable', 1.5);
    add('image_attributes', 'images', 'na', crawlCtx.isSpaIncomplete ? 'Not Tested in client-side JS shell' : 'No images on page', 'unavailable', 1);
  } else {
    const withGoodAlt = imgs.length - missingAltImgs.length;
    const pct = Math.round((withGoodAlt / imgs.length) * 100);
    add(
      'alt',
      'images',
      pct === 100 ? 'pass' : pct >= 80 ? 'warn' : 'fail',
      `${pct}% of ${imgs.length} images have non-empty alt (${emptyAltCount} empty alt)`,
      'fact',
      1.5,
      `${withGoodAlt}/${imgs.length} <img> tags have descriptive alt`
    );
    const dimPct = Math.round(((imgs.length - missingDimCount) / imgs.length) * 100);
    add(
      'image_attributes',
      'images',
      dimPct >= 80 && (modernFormatCount > 0 || imgs.length <= 2) ? 'pass' : 'warn',
      `${dimPct}% have width/height, ${lazyCount} lazy-loaded, ${modernFormatCount} WebP/AVIF/SVG`,
      'fact',
      1
    );
  }

  // Technical
  add('https', 'technical', u.protocol === 'https:' ? 'pass' : 'fail', u.protocol, 'fact', 2, `URL scheme: ${u.protocol}`);
  add('viewport', 'technical', $('meta[name="viewport" i]').length ? 'pass' : 'fail', $('meta[name="viewport" i]').length ? 'Configured' : 'Missing mobile viewport', 'fact', 1.5);
  add('canonical', 'technical', canonicalHref ? 'pass' : 'warn', canonicalHref ? canonicalHref.slice(0, 100) : 'Missing rel=canonical', 'fact', 1);
  add(
    'robots_meta',
    'technical',
    hasNoindex ? 'fail' : 'pass',
    hasNoindex ? `Blocked by ${robotsMeta.includes('noindex') ? 'meta robots' : 'X-Robots-Tag'}: noindex` : 'Indexable (no noindex directive)',
    'fact',
    1,
    `meta robots="${robotsMeta || 'none'}", X-Robots-Tag="${xRobots || 'none'}"`
  );

  const hasJsonLd = $('script[type="application/ld+json" i]').length > 0;
  const hasMicrodata = $('[itemscope]').length > 0;
  add(
    'structured_data',
    'technical',
    hasJsonLd || hasMicrodata ? 'pass' : 'warn',
    hasJsonLd ? `${$('script[type="application/ld+json" i]').length} JSON-LD block(s)` : hasMicrodata ? 'Microdata detected' : 'No Schema.org JSON-LD found',
    'fact',
    1
  );

  const redirectCount = Number(meta.redirectCount || 0);
  add('redirects', 'technical', redirectCount <= 1 ? 'pass' : 'warn', redirectCount === 0 ? 'Direct HTTP response (0 redirects)' : `${redirectCount} redirect hop(s)`, 'fact', 1);

  // Reproducible payload check (RTT measured separately so ping jitter never shifts SEO score)
  const htmlSizeKb = Math.round(((meta.byteSize || Buffer.byteLength(html, 'utf8')) / 1024) * 10) / 10;
  const stylesheetCount = $('link[rel="stylesheet" i]').length;
  const totalResources = crawlCtx.scriptCount + stylesheetCount + imgs.length;
  if (meta.status != null) {
    add(
      'performance_server',
      'technical',
      htmlSizeKb <= 500 ? 'pass' : 'warn',
      `HTML payload ${htmlSizeKb}KB, ${totalResources} refs, encoding=${meta.contentEncoding || 'unspecified'} (TTFB ${meta.responseTimeMs ?? '–'}ms; not Core Web Vitals)`,
      'heuristic',
      0.5
    );
  } else {
    add('performance_server', 'technical', 'na', 'Timing unavailable in offline HTML check', 'unavailable', 0.5);
  }

  add('robots_txt', 'technical', 'na', 'Pending live probe', 'unavailable', 1);
  add('sitemap', 'technical', 'na', 'Pending live probe', 'unavailable', 1);

  // Links
  let internal = 0;
  let external = 0;
  let emptyLinks = 0;
  $('a').each((_, e) => {
    const h = ($(e).attr('href') || '').trim();
    if (!h || h === '#' || h.startsWith('javascript:')) {
      emptyLinks++;
      return;
    }
    try {
      new URL(h, pageUrl).host === u.host ? internal++ : external++;
    } catch {
      emptyLinks++;
    }
  });
  if (crawlCtx.isSpaIncomplete && internal + external + emptyLinks === 0) {
    add('links', 'links', 'na', 'No static links in JS shell (Not Tested)', 'unavailable', 1);
  } else {
    add('links', 'links', emptyLinks ? 'warn' : 'pass', `${internal} internal, ${external} external, ${emptyLinks} empty/invalid`, 'fact', 1);
  }

  // Content
  if (crawlCtx.isSpaIncomplete) {
    add('content', 'content', 'na', `${words} static words (${crawlCtx.siteType} — marked Not Tested)`, 'unavailable', 1);
  } else {
    const normWords = wordsArr.map((w) => w.toLowerCase().replace(/[^a-z0-9]/g, '')).filter((w) => w.length > 3);
    const uniqueRatio = normWords.length > 30 ? new Set(normWords).size / normWords.length : 1;
    const repetitive = normWords.length > 60 && uniqueRatio < 0.25;
    add(
      'content',
      'content',
      words === 0 ? 'fail' : words < 300 || repetitive ? 'warn' : 'pass',
      `${words} words extracted${repetitive ? ' (high repetition ratio)' : ''} (heuristic)`,
      'heuristic',
      1,
      `Extracted ${words} visible words (unique ratio ${(uniqueRatio * 100).toFixed(0)}%)`
    );
  }

  if (targetKeywords.length > 0 && !crawlCtx.isSpaIncomplete) {
    const corpus = `${title} ${desc} ${h1Els.join(' ')} ${rawBodyText}`.toLowerCase();
    const matched = targetKeywords.filter((kw) => corpus.includes(String(kw).toLowerCase()));
    add('keyword_usage', 'content', matched.length > 0 ? 'pass' : 'warn', `${matched.length}/${targetKeywords.length} tracked keywords present`, 'fact', 1);
  }

  const issueMap = new Map();
  for (const c of checks) {
    if (REC[c.id] && (c.status === 'fail' || c.status === 'warn') && !issueMap.has(c.id)) {
      const r = REC[c.id];
      issueMap.set(c.id, {
        title: r[0],
        description: `${r[1]} Found: ${c.detail}${c.evidence && c.evidence !== c.detail ? ` (Evidence: ${c.evidence})` : ''}`,
        category: c.category,
        severity: c.status === 'warn' && r[3] !== 'critical' ? 'low' : r[3],
        affected_url: pageUrl,
        recommendation: r[2]
      });
    }
  }

  const conf = finalizeConfidence(checks, crawlCtx, false);

  return {
    checks,
    issues: [...issueMap.values()],
    ...conf,
    crawl_limitations: crawlCtx.limitations,
    performance_metrics: {
      measured_scope: 'Server-side HTTP/HTML telemetry only (Core Web Vitals require Lighthouse / PageSpeed Insights API)',
      http_status: meta.status || null,
      response_time_ms: meta.responseTimeMs || null,
      html_size_kb: htmlSizeKb,
      content_encoding: meta.contentEncoding || 'unspecified',
      redirect_count: redirectCount,
      script_count: crawlCtx.scriptCount,
      stylesheet_count: stylesheetCount,
      image_count: imgs.length,
      total_html_resources: totalResources
    },
    page_context: {
      title: title || '',
      description: desc || '',
      h1_list: h1Els,
      h2_list: h2Els,
      word_count: words,
      body_sample: rawBodyText.slice(0, 2000),
      missing_alt_images: missingAltImgs.slice(0, 10),
      url: pageUrl,
      site_type: crawlCtx.siteType,
      crawl_limitations: crawlCtx.limitations
    }
  };
}

/**
 * Fetches /robots.txt BEFORE crawling and evaluates RFC 9309 crawl permissions
 * for user-agent 'SEOVISTA' vs target URL pathname.
 */
async function probeRobotsPolicy(targetUrl) {
  const u = new URL(targetUrl);
  const targetPath = (u.pathname || '/') + (u.search || '');
  let robotsStatus = 'na';
  let robotsDetail = 'Could not verify /robots.txt';
  let allowed = true;
  let disallowAll = false;
  let matchedRule = null;
  let declaredSitemaps = [];

  try {
    const r = await safeGet(`${u.origin}/robots.txt`, 3, { timeout: 6000 });
    if (r.status >= 200 && r.status < 300) {
      const parsed = parseRobotsTxt(r.body || '');
      declaredSitemaps = parsed.sitemaps;
      const evalRes = isPathAllowed(targetPath, parsed, 'SEOVISTA');
      allowed = evalRes.allowed;
      disallowAll = evalRes.disallowAll;
      matchedRule = evalRes.matchedRule;
      robotsStatus = !allowed ? 'fail' : disallowAll ? 'warn' : 'pass';
      robotsDetail = !allowed
        ? `Disallowed for SEOVISTA crawler (${matchedRule}; agent=${evalRes.matchedAgent})`
        : `Permitted (${declaredSitemaps.length} Sitemap directive${declaredSitemaps.length === 1 ? '' : 's'})`;
    } else if (r.status === 404 || r.status === 410) {
      robotsStatus = 'warn';
      robotsDetail = `Not found (HTTP ${r.status}; crawling allowed by default)`;
    } else {
      robotsStatus = 'na';
      robotsDetail = `Returned HTTP ${r.status} (Not Tested)`;
    }
  } catch {
    robotsStatus = 'na';
    robotsDetail = 'Could not be verified';
  }

  return { robotsStatus, robotsDetail, allowed, disallowAll, matchedRule, declaredSitemaps };
}

async function probeSitemap(origin, declaredSitemaps = []) {
  const targets = declaredSitemaps.length ? declaredSitemaps.slice(0, 2) : [`${origin}/sitemap.xml`];
  for (const smUrl of targets) {
    try {
      const sm = await safeGet(smUrl, 3, { timeout: 6000 });
      if (sm.status >= 200 && sm.status < 300) {
        return { sitemapStatus: 'pass', sitemapDetail: `Found (${smUrl})` };
      }
      if (sm.status === 404 || sm.status === 410) {
        return { sitemapStatus: 'warn', sitemapDetail: `Not found at ${smUrl}` };
      }
    } catch { /* fallback */ }
  }
  return { sitemapStatus: 'na', sitemapDetail: 'Could not verify XML sitemap' };
}

async function auditUrl(url, options = {}) {
  const u = new URL(url);
  // Step 1: Check robots.txt BEFORE crawling target page!
  const robotsPolicy = await probeRobotsPolicy(url);

  if (!robotsPolicy.allowed) {
    const reason = `URL "${u.pathname || '/'}" is disallowed by ${u.origin}/robots.txt (${robotsPolicy.matchedRule}). SEOVISTA respects robots.txt and did not fetch or bypass the page.`;
    const checks = [
      { id: 'https', category: 'technical', status: u.protocol === 'https:' ? 'pass' : 'fail', detail: u.protocol, type: 'fact', weight: 2, evidence: `Scheme: ${u.protocol}` },
      { id: 'robots_txt', category: 'technical', status: 'fail', detail: robotsPolicy.robotsDetail, type: 'fact', weight: 1, evidence: robotsPolicy.matchedRule },
      ...['title', 'description', 'open_graph', 'url_structure'].map((id) => ({ id, category: 'metadata', status: 'na', detail: 'Not Tested (disallowed by robots.txt)', type: 'unavailable', weight: 1 })),
      ...['h1', 'headings_hierarchy'].map((id) => ({ id, category: 'headings', status: 'na', detail: 'Not Tested (disallowed by robots.txt)', type: 'unavailable', weight: 1 })),
      ...['alt', 'image_attributes'].map((id) => ({ id, category: 'images', status: 'na', detail: 'Not Tested (disallowed by robots.txt)', type: 'unavailable', weight: 1 })),
      ...['viewport', 'canonical', 'robots_meta', 'structured_data', 'conflicting_metadata', 'redirects', 'performance_server', 'sitemap'].map((id) => ({ id, category: 'technical', status: 'na', detail: 'Not Tested (disallowed by robots.txt)', type: 'unavailable', weight: 1 })),
      { id: 'links', category: 'links', status: 'na', detail: 'Not Tested (disallowed by robots.txt)', type: 'unavailable', weight: 1 },
      { id: 'content', category: 'content', status: 'na', detail: 'Not Tested (disallowed by robots.txt)', type: 'unavailable', weight: 1 }
    ];

    const conf = finalizeConfidence(checks, { isGated: true, isSpaIncomplete: false }, true);
    return {
      checks,
      issues: [{
        title: REC.robots_txt[0],
        description: `${REC.robots_txt[1]} Found: ${robotsPolicy.robotsDetail}`,
        category: 'technical',
        severity: 'high',
        affected_url: url,
        recommendation: 'If this page should be indexed or audited, allow crawler access in robots.txt.'
      }],
      ...conf,
      crawl_limitations: [reason],
      performance_metrics: {
        measured_scope: 'Page fetch skipped due to robots.txt Disallow policy',
        http_status: null,
        response_time_ms: null,
        html_size_kb: null
      },
      page_context: {
        title: '',
        description: '',
        h1_list: [],
        h2_list: [],
        word_count: 0,
        body_sample: '',
        missing_alt_images: [],
        url,
        site_type: 'Disallowed by robots.txt (Not Crawled)',
        crawl_limitations: [reason]
      }
    };
  }

  // Step 2: Safely fetch target URL
  const r = await safeGet(url);
  if ([401, 403, 429].includes(r.status)) {
    const blockedMsg = `Target server returned HTTP ${r.status} (${r.status === 429 ? 'rate-limited' : 'access restricted'}). Protected content, metadata, headings, and images are marked Not Tested.`;
    const parsed = new URL(r.finalUrl);
    const checks = [
      { id: 'https', category: 'technical', status: parsed.protocol === 'https:' ? 'pass' : 'fail', detail: parsed.protocol, type: 'fact', weight: 2 },
      { id: 'robots_txt', category: 'technical', status: robotsPolicy.robotsStatus, detail: robotsPolicy.robotsDetail, type: 'fact', weight: 1 },
      ...['title', 'description', 'h1', 'alt', 'viewport', 'canonical', 'robots_meta', 'links', 'content'].map((id) => ({
        id,
        category: id === 'title' || id === 'description' ? 'metadata' : id === 'h1' ? 'headings' : id === 'alt' ? 'images' : id === 'links' ? 'links' : id === 'content' ? 'content' : 'technical',
        status: 'na',
        detail: `Not Tested (HTTP ${r.status})`,
        type: 'unavailable',
        weight: 1
      }))
    ];
    const conf = finalizeConfidence(checks, { isGated: true, isSpaIncomplete: false }, false);
    return {
      checks,
      issues: [],
      ...conf,
      crawl_limitations: [blockedMsg],
      performance_metrics: {
        measured_scope: 'Server-side HTTP telemetry only (body blocked)',
        http_status: r.status,
        response_time_ms: r.responseTimeMs,
        html_size_kb: Math.round((r.byteSize / 1024) * 10) / 10,
        content_encoding: r.contentEncoding || 'unspecified',
        redirect_count: r.redirectCount
      },
      page_context: {
        title: '',
        description: '',
        h1_list: [],
        h2_list: [],
        word_count: 0,
        body_sample: '',
        missing_alt_images: [],
        url: r.finalUrl,
        site_type: `Restricted / Blocked (HTTP ${r.status})`,
        crawl_limitations: [blockedMsg]
      }
    };
  }

  if (r.status >= 400) {
    throw new Error('Site returned HTTP ' + r.status);
  }
  if (r.contentType && !/html|xml|text/i.test(r.contentType)) {
    throw new Error(`Unsupported non-HTML content type: ${r.contentType}`);
  }

  const a = analyzeHtml(r.body, r.finalUrl, { ...options, meta: r });
  const o = new URL(r.finalUrl).origin;
  const sm = await probeSitemap(o, robotsPolicy.declaredSitemaps);

  const rc = a.checks.find((x) => x.id === 'robots_txt');
  if (rc) {
    rc.status = robotsPolicy.robotsStatus;
    rc.detail = robotsPolicy.robotsDetail;
    rc.type = robotsPolicy.robotsStatus === 'na' ? 'unavailable' : 'fact';
    rc.evidence = robotsPolicy.matchedRule || robotsPolicy.robotsDetail;
  }
  const scCheck = a.checks.find((x) => x.id === 'sitemap');
  if (scCheck) {
    scCheck.status = sm.sitemapStatus;
    scCheck.detail = sm.sitemapDetail;
    scCheck.type = sm.sitemapStatus === 'na' ? 'unavailable' : 'fact';
    scCheck.evidence = sm.sitemapDetail;
  }

  // Only emit robots_txt/sitemap issues if page was auditable (not gated)
  if (a.audit_status !== 'NOT AUDITABLE') {
    const existingTitles = new Set(a.issues.map((i) => i.title));
    for (const checkId of ['robots_txt', 'sitemap']) {
      const ck = a.checks.find((x) => x.id === checkId);
      if (ck && (ck.status === 'warn' || ck.status === 'fail') && REC[checkId] && !existingTitles.has(REC[checkId][0])) {
        a.issues.push({
          title: REC[checkId][0],
          description: `${REC[checkId][1]} Found: ${ck.detail}`,
          category: ck.category,
          severity: REC[checkId][3],
          affected_url: r.finalUrl,
          recommendation: REC[checkId][2]
        });
      }
    }
  }

  // Recompute final confidence after robots_txt and sitemap resolved
  const conf = finalizeConfidence(a.checks, {
    isGated: a.audit_status === 'NOT AUDITABLE',
    isSpaIncomplete: /SPA Shell/i.test(a.page_context?.site_type || '')
  }, robotsPolicy.disallowAll);

  return {
    ...a,
    ...conf
  };
}

module.exports = { analyzeHtml, auditUrl, detectCrawlContext, probeRobotsPolicy };
