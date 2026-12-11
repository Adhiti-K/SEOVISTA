const axios = require('axios');
const net = require('net');
const { assertSafeUrl } = require('./ssrf');

/**
 * Creates a Node dns.lookup override pinned to SSRF-validated IP records
 * so HTTP clients cannot be tricked by DNS rebinding between check and connect.
 */
function createPinnedLookup(resolved) {
  if (!Array.isArray(resolved) || !resolved.length) return undefined;
  return (hostname, options, callback) => {
    let cb = callback;
    let opts = options;
    if (typeof options === 'function') {
      cb = options;
      opts = {};
    }
    const wantAll = opts && opts.all;
    const reqFamily = opts && opts.family;
    const matched = reqFamily
      ? resolved.filter((r) => r.family === reqFamily)
      : resolved;
    const list = matched.length ? matched : resolved;

    if (wantAll) {
      return cb(null, list.map((r) => ({ address: r.address, family: r.family || (net.isIPv6(r.address) ? 6 : 4) })));
    }
    const pick = list[0];
    return cb(null, pick.address, pick.family || (net.isIPv6(pick.address) ? 6 : 4));
  };
}

function classifyFetchError(e) {
  if (e.code === 'ECONNABORTED' || /timeout/i.test(e.message)) {
    return 'Request timed out while waiting for target server';
  }
  if (e.code === 'ENOTFOUND' || e.code === 'EAI_AGAIN') {
    return 'DNS resolution failed for domain';
  }
  if (e.code === 'ECONNREFUSED') {
    return 'Target server refused connection';
  }
  if (/Too many redirects/i.test(e.message)) {
    return 'Redirect loop or excessive redirects detected';
  }
  return e.message;
}

async function safeGet(u, max = 5, options = {}) {
  let cur = u;
  const redirectChain = [];
  const startTotal = Date.now();
  const extraHeaders = options.headers || {};

  try {
    for (let i = 0; i <= max; i++) {
      const verified = await assertSafeUrl(cur);
      const hopStart = Date.now();
      const lookup = createPinnedLookup(verified._resolved);

      let r;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          r = await axios.get(cur, {
            maxRedirects: 0,
            timeout: options.timeout || 10000,
            maxContentLength: options.maxContentLength || 2e6,
            responseType: 'text',
            validateStatus: () => true,
            ...(lookup ? { lookup } : {}),
            headers: {
              'User-Agent': 'SEOVISTA/1.0 (+https://seovista.local/crawler)',
              'Accept': 'text/html,application/xhtml+xml,text/plain,application/xml;q=0.9,*/*;q=0.8',
              'Accept-Encoding': 'gzip, deflate, br',
              ...extraHeaders
            }
          });
          break;
        } catch (netErr) {
          const msg = String(netErr.message || '');
          const retryable = ['ECONNRESET', 'ETIMEDOUT'].includes(netErr.code) || /socket disconnected|TLS/i.test(msg);
          if (attempt === 0 && retryable) {
            await new Promise((res) => setTimeout(res, 700));
            continue;
          }
          throw netErr;
        }
      }

      const hopMs = Date.now() - hopStart;
      if (r.status >= 300 && r.status < 400 && r.headers.location) {
        const nextUrl = new URL(r.headers.location, cur).href;
        if (redirectChain.some((h) => h.to === nextUrl)) {
          throw new Error('Redirect loop detected');
        }
        redirectChain.push({ from: cur, to: nextUrl, status: r.status, ms: hopMs });
        cur = nextUrl;
        continue;
      }

      const bodyStr = typeof r.data === 'string' ? r.data : JSON.stringify(r.data || '');
      const headers = r.headers || {};
      return {
        status: r.status,
        body: bodyStr,
        finalUrl: cur,
        headers,
        contentType: String(headers['content-type'] || '').toLowerCase(),
        contentEncoding: String(headers['content-encoding'] || '').toLowerCase() || null,
        xRobotsTag: String(headers['x-robots-tag'] || '').toLowerCase() || null,
        responseTimeMs: Date.now() - startTotal,
        byteSize: Buffer.byteLength(bodyStr, 'utf8'),
        redirectCount: redirectChain.length,
        redirectChain
      };
    }
    throw new Error('Too many redirects');
  } catch (e) {
    throw new Error(classifyFetchError(e));
  }
}

module.exports = { safeGet, createPinnedLookup, classifyFetchError };
