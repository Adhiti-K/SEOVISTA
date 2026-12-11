const dns = require('dns').promises;
const net = require('net');

// Only allow standard web ports to avoid probing SSH, Postgres, Redis, SMTP, etc.
const ALLOWED_PORTS = new Set(['', '80', '443', '8080', '8443']);

function privateIp(ip) {
  if (!ip || typeof ip !== 'string') return true;
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
    const [a, b] = parts;
    return (
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127) ||
      a >= 224 // Multicast / reserved
    );
  }
  const l = ip.toLowerCase();
  if (l.startsWith('::ffff:')) return privateIp(l.slice(7));
  return (
    l === '::1' ||
    l === '::' ||
    l.startsWith('fc') ||
    l.startsWith('fd') ||
    l.startsWith('fe80') ||
    l.startsWith('ff')
  );
}

/**
 * Validates URL syntax, scheme, hostname, port, and DNS-resolved IPs.
 * Returns the parsed URL and validated IP addresses for DNS-rebinding-safe pinning.
 */
async function resolveAndAssertSafeUrl(u) {
  let url;
  try {
    url = new URL(u);
  } catch {
    throw new Error('Invalid URL');
  }
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error('Only http/https allowed');
  }
  if (url.username || url.password) {
    throw new Error('Credentials in URL are not allowed');
  }
  if (!ALLOWED_PORTS.has(url.port)) {
    throw new Error('Restricted port not allowed');
  }

  const h = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (
    !h ||
    h === 'localhost' ||
    h.endsWith('.localhost') ||
    h.endsWith('.internal') ||
    h.endsWith('.local') ||
    h === 'metadata.google.internal'
  ) {
    throw new Error('Blocked host');
  }

  let records;
  if (net.isIP(h)) {
    records = [{ address: h, family: net.isIPv6(h) ? 6 : 4 }];
  } else {
    records = await dns.lookup(h, { all: true });
  }

  if (!records.length || records.some((x) => privateIp(x.address))) {
    throw new Error('Blocked address');
  }

  url._resolved = records;
  return url;
}

async function assertSafeUrl(u) {
  return resolveAndAssertSafeUrl(u);
}

module.exports = { privateIp, assertSafeUrl, resolveAndAssertSafeUrl, ALLOWED_PORTS };
