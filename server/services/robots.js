/**
 * RFC 9309-aligned robots.txt parser and path evaluator.
 * Properly separates User-agent groups, respects specific crawler tokens
 * (e.g., SEOVISTA) over wildcard (*), and applies longest-match precedence.
 */

function parseRobotsTxt(rawText = '') {
  const groups = [];
  const sitemaps = [];
  let currentAgents = [];
  let currentRules = [];
  let sawRuleInGroup = false;

  const lines = String(rawText).split(/\r?\n/);

  const flush = () => {
    if (currentAgents.length && currentRules.length) {
      groups.push({ agents: [...currentAgents], rules: [...currentRules] });
    }
    currentAgents = [];
    currentRules = [];
    sawRuleInGroup = false;
  };

  for (const rawLine of lines) {
    const clean = rawLine.split('#')[0].trim();
    if (!clean) {
      // Blank lines terminate groups only if rules were already seen
      if (sawRuleInGroup) flush();
      continue;
    }

    const colon = clean.indexOf(':');
    if (colon === -1) continue;

    const field = clean.slice(0, colon).trim().toLowerCase();
    const val = clean.slice(colon + 1).trim();

    if (field === 'user-agent') {
      if (sawRuleInGroup) flush();
      if (val) currentAgents.push(val.toLowerCase());
    } else if (field === 'disallow' || field === 'allow') {
      sawRuleInGroup = true;
      currentRules.push({ type: field, path: val });
    } else if (field === 'sitemap' && /^https?:\/\//i.test(val)) {
      if (!sitemaps.includes(val)) sitemaps.push(val);
    }
  }
  flush();

  return { groups, sitemaps };
}

function matchRobotsPattern(targetPath, pattern) {
  if (!pattern) return false;
  let anchoredEnd = false;
  let pat = pattern;
  if (pat.endsWith('$')) {
    anchoredEnd = true;
    pat = pat.slice(0, -1);
  }
  const escaped = pat
    .split('*')
    .map((seg) => seg.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*');
  const regex = new RegExp(`^${escaped}${anchoredEnd ? '$' : ''}`);
  return regex.test(targetPath);
}

/**
 * Evaluates whether a path (pathname + search) is permitted for `userAgent`.
 */
function isPathAllowed(targetPathWithQuery = '/', parsed, userAgent = 'seovista') {
  if (!parsed || !Array.isArray(parsed.groups) || !parsed.groups.length) {
    return { allowed: true, matchedRule: null, matchedAgent: null, disallowAll: false };
  }

  const uaLower = userAgent.toLowerCase();
  const specificGroups = parsed.groups.filter((g) =>
    g.agents.some((a) => a !== '*' && (uaLower.includes(a) || a.includes(uaLower)))
  );
  const wildcardGroups = parsed.groups.filter((g) => g.agents.includes('*'));

  const activeGroups = specificGroups.length ? specificGroups : wildcardGroups;
  if (!activeGroups.length) {
    return { allowed: true, matchedRule: null, matchedAgent: null, disallowAll: false };
  }

  const matchedAgent = specificGroups.length ? activeGroups[0].agents.join(', ') : '*';
  const allRules = activeGroups.flatMap((g) => g.rules);

  // Empty Disallow means allow all in RFC 9309
  const effectiveRules = allRules.filter((r) => !(r.type === 'disallow' && r.path === ''));
  let best = null;

  for (const r of effectiveRules) {
    if (matchRobotsPattern(targetPathWithQuery, r.path)) {
      const len = r.path.length;
      if (!best || len > best.length || (len === best.length && r.type === 'allow')) {
        best = { type: r.type, path: r.path, length: len };
      }
    }
  }

  const rootAllowed = (() => {
    let bestRoot = null;
    for (const r of effectiveRules) {
      if (matchRobotsPattern('/', r.path)) {
        const len = r.path.length;
        if (!bestRoot || len > bestRoot.length || (len === bestRoot.length && r.type === 'allow')) {
          bestRoot = { type: r.type, path: r.path, length: len };
        }
      }
    }
    return !bestRoot || bestRoot.type === 'allow';
  })();

  const allowed = !best || best.type === 'allow';
  return {
    allowed,
    matchedRule: best ? `${best.type === 'allow' ? 'Allow' : 'Disallow'}: ${best.path}` : null,
    matchedAgent,
    disallowAll: !rootAllowed
  };
}

module.exports = { parseRobotsTxt, isPathAllowed, matchRobotsPattern };
