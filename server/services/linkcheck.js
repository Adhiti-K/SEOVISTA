const axios = require('axios');
const cheerio = require('cheerio');
const { assertSafeUrl } = require('./ssrf');
const { createPinnedLookup } = require('./fetcher');

const MAX_LINKS = 50;
const CONCURRENCY = 5;

function extractLinks(html, pageUrl) {
  const $ = cheerio.load(html);
  const base = new URL(pageUrl);
  const seen = new Map();
  $('a[href]').each((_, e) => {
    const h = ($(e).attr('href') || '').trim();
    if (!h || h.startsWith('#') || /^(mailto|tel|javascript|data):/i.test(h)) return;
    try {
      const u = new URL(h, pageUrl);
      if (!['http:', 'https:'].includes(u.protocol)) return;
      u.hash = '';
      if (!seen.has(u.href)) seen.set(u.href, u.host === base.host);
    } catch { /* ignore malformed href */ }
  });
  return [...seen.entries()].slice(0, MAX_LINKS).map(([url, internal]) => ({ url, internal }));
}

function classify(status, redirected) {
  if (status >= 200 && status < 300) return redirected ? 'redirected' : 'working';
  if ([401, 403, 429, 451].includes(status)) return 'blocked';
  if (status === 404 || status === 410) return 'confirmed_broken';
  if (status >= 500) return 'server_error';
  return 'unverified';
}

const H = { 'User-Agent': 'SEOVISTA/1.0 link-checker' };

async function checkLink(u) {
  try {
    let cur = u;
    let hops = 0;
    let red = false;
    const visited = new Set([cur]);

    for (;;) {
      const verified = await assertSafeUrl(cur);
      const lookup = createPinnedLookup(verified._resolved);

      let r = await axios.head(cur, {
        maxRedirects: 0,
        timeout: 8000,
        validateStatus: () => true,
        ...(lookup ? { lookup } : {}),
        headers: H
      });

      if (r.status === 405 || r.status === 501 || r.status === 403) {
        r = await axios.get(cur, {
          maxRedirects: 0,
          timeout: 8000,
          validateStatus: () => true,
          ...(lookup ? { lookup } : {}),
          headers: H,
          responseType: 'stream'
        });
        if (r.data && typeof r.data.destroy === 'function') r.data.destroy();
      }

      if (r.status >= 300 && r.status < 400 && r.headers.location) {
        red = true;
        cur = new URL(r.headers.location, cur).href;
        if (visited.has(cur) || ++hops > 5) {
          return {
            category: 'unverified',
            status_code: null,
            detail: visited.has(cur) ? 'Redirect loop detected' : 'Too many redirects',
            final_url: cur
          };
        }
        visited.add(cur);
        continue;
      }

      return {
        category: classify(r.status, red),
        status_code: r.status,
        detail: red ? `Followed ${hops} redirect(s)` : '',
        final_url: cur
      };
    }
  } catch (e) {
    if (e.code === 'ECONNABORTED' || /timeout/i.test(e.message)) {
      return {
        category: 'timeout',
        status_code: null,
        detail: 'Request timed out (temporary network delay, not confirmed broken)'
      };
    }
    if (/Blocked|Only http|Invalid URL|Restricted port|Credentials/i.test(e.message)) {
      return {
        category: 'unverified',
        status_code: null,
        detail: 'Skipped by SEOVISTA SSRF safety rules'
      };
    }
    return {
      category: 'unverified',
      status_code: null,
      detail: 'Could not verify (network error): ' + (e.code || e.message)
    };
  }
}

async function checkAll(links) {
  const out = [];
  const cache = new Map();
  let i = 0;

  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, Math.max(1, links.length)) }, async () => {
      while (i < links.length) {
        const l = links[i++];
        let res = cache.get(l.url);
        if (!res) {
          res = await checkLink(l.url);
          cache.set(l.url, res);
        }
        out.push({ ...l, ...res });
      }
    })
  );

  return out;
}

module.exports = { extractLinks, classify, checkLink, checkAll };
