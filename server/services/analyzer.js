const cheerio = require('cheerio');
const { safeGet } = require('./fetcher');
const { score } = require('./scoring');

const REC = {
  title: ['Missing or poorly sized title', 'Titles are the main snippet headline in search results.', 'Write a unique 30-60 character title.', 'high'],
  description: ['Missing or poorly sized meta description', 'Descriptions influence click-through from results.', 'Add a 70-160 character meta description.', 'medium'],
  h1: ['H1 heading problem', 'A single H1 clarifies the page topic.', 'Use exactly one descriptive H1.', 'high'],
  alt: ['Images missing alt text', 'Alt text aids accessibility and image search.', 'Add descriptive alt attributes.', 'medium'],
  https: ['Site not served over HTTPS', 'HTTPS is a trust and ranking signal.', 'Serve the site over HTTPS.', 'critical'],
  viewport: ['Missing viewport meta tag', 'Needed for mobile-friendly rendering.', 'Add <meta name="viewport" content="width=device-width, initial-scale=1">.', 'high'],
  canonical: ['Missing canonical URL', 'Prevents duplicate-content ambiguity.', 'Add a rel=canonical link.', 'low'],
  content: ['Thin content', 'Very short pages rarely satisfy search intent.', 'Expand with useful content (300+ words).', 'medium']
};

function analyzeHtml(html, pageUrl) {
  const $ = cheerio.load(html);
  const checks = [];
  const add = (id, category, status, detail, type = 'fact') => checks.push({ id, category, status, detail, type });

  const title = $('title').first().text().trim();
  add('title', 'metadata', !title ? 'fail' : (title.length < 30 || title.length > 60 ? 'warn' : 'pass'), `Length ${title.length}`);

  const desc = ($('meta[name=description]').attr('content') || '').trim();
  add('description', 'metadata', !desc ? 'fail' : (desc.length < 70 || desc.length > 160 ? 'warn' : 'pass'), `Length ${desc.length}`);

  const h1Els = $('h1').map((_, e) => $(e).text().trim()).get().filter(Boolean);
  const h2Els = $('h2').map((_, e) => $(e).text().trim()).get().filter(Boolean).slice(0, 10);
  const h1 = h1Els.length;
  add('h1', 'headings', h1 === 1 ? 'pass' : (h1 === 0 ? 'fail' : 'warn'), `${h1} H1 tags`);

  const imgs = $('img');
  const missingAltImgs = [];
  imgs.each((_, e) => {
    const alt = ($(e).attr('alt') || '').trim();
    if (!alt) {
      const src = $(e).attr('src') || '';
      let filename = '';
      try {
        filename = src.split('/').pop().split('?')[0];
      } catch {
        filename = src;
      }
      // Get adjacent text or parent context
      const parentText = $(e).parent().text().replace(/\s+/g, ' ').trim().slice(0, 80);
      missingAltImgs.push({
        src: src.slice(0, 150),
        filename: filename.slice(0, 50) || 'image',
        context: parentText || null
      });
    }
  });

  const noAlt = missingAltImgs.length;
  if (!imgs.length) add('alt', 'images', 'na', 'No images');
  else {
    const pct = Math.round((imgs.length - noAlt) / imgs.length * 100);
    add('alt', 'images', pct === 100 ? 'pass' : pct >= 80 ? 'warn' : 'fail', `${pct}% of ${imgs.length} images have alt`);
  }

  const u = new URL(pageUrl);
  add('https', 'technical', u.protocol === 'https:' ? 'pass' : 'fail', u.protocol);
  add('viewport', 'technical', $('meta[name=viewport]').length ? 'pass' : 'fail', '');
  add('canonical', 'technical', $('link[rel=canonical]').length ? 'pass' : 'warn', '');
  add('robots_txt', 'technical', 'na', 'Not checked in this version', 'unavailable');
  add('sitemap', 'technical', 'na', 'Not checked in this version', 'unavailable');

  let internal = 0, external = 0, empty = 0;
  $('a').each((_, e) => {
    const h = ($(e).attr('href') || '').trim();
    if (!h || h === '#' || h.startsWith('javascript:')) {
      empty++;
      return;
    }
    try {
      new URL(h, pageUrl).host === u.host ? internal++ : external++;
    } catch {
      empty++;
    }
  });
  add('links', 'links', empty ? 'warn' : 'pass', `${internal} internal, ${external} external, ${empty} empty/invalid`);

  $('script,style,noscript,nav,footer').remove();
  const rawBodyText = $('body').text().replace(/\s+/g, ' ').trim();
  const words = rawBodyText.split(/\s+/).filter(Boolean).length;
  add('content', 'content', words === 0 ? 'fail' : words < 300 ? 'warn' : 'pass', `${words} words (heuristic)`, 'heuristic');

  const issues = checks.filter(c => REC[c.id] && (c.status === 'fail' || c.status === 'warn')).map(c => {
    const r = REC[c.id];
    return {
      title: r[0],
      description: r[1] + ' Found: ' + c.detail,
      category: c.category,
      severity: c.status === 'warn' && r[3] !== 'critical' ? 'low' : r[3],
      affected_url: pageUrl,
      recommendation: r[2]
    };
  });

  // Comprehensive extracted context for AI optimization
  const page_context = {
    title: title || '',
    description: desc || '',
    h1_list: h1Els,
    h2_list: h2Els,
    word_count: words,
    body_sample: rawBodyText.slice(0, 2000), // First ~350-400 words of authentic body content
    missing_alt_images: missingAltImgs.slice(0, 10),
    url: pageUrl
  };

  const s = score(checks);
  return { checks, issues, overall: s.overall, categories: s.categories, page_context };
}

async function probe(origin, path) {
  try {
    const r = await safeGet(origin + path, 3);
    return r.status < 400 ? 'pass' : (r.status === 404 ? 'warn' : 'na');
  } catch {
    return 'na';
  }
}

async function auditUrl(url) {
  const r = await safeGet(url);
  if (r.status >= 400) throw new Error('Site returned HTTP ' + r.status);
  const a = analyzeHtml(r.body, r.finalUrl);
  const o = new URL(r.finalUrl).origin;

  for (const [id, p] of [['robots_txt', '/robots.txt'], ['sitemap', '/sitemap.xml']]) {
    const st = await probe(o, p);
    const c = a.checks.find(x => x.id === id);
    c.status = st;
    c.detail = st === 'na' ? 'Could not be verified' : (st === 'pass' ? 'Found' : 'Not found');
    c.type = st === 'na' ? 'unavailable' : 'fact';
  }

  const { score: computeScore } = require('./scoring');
  const sc = computeScore(a.checks);
  a.overall = sc.overall;
  a.categories = sc.categories;
  return a;
}

module.exports = { analyzeHtml, auditUrl };
