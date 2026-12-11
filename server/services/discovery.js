const cheerio = require('cheerio');
const axios = require('axios');
const { safeGet } = require('./fetcher');
const { extractBusinessProfile, classifyDiscoveredCandidates } = require('./gemini');

// Directories, social media, reference hubs, and job sites excluded from competitor ranking
const BLOCKED = [
  'wikipedia.org', 'facebook.com', 'instagram.com', 'twitter.com', 'x.com',
  'linkedin.com', 'youtube.com', 'pinterest.com', 'reddit.com', 'quora.com',
  'amazon.com', 'yelp.com', 'tripadvisor.com', 'medium.com', 'glassdoor.com',
  'indeed.com', 'github.com', 'apple.com', 'play.google.com', 'cloudflare.com',
  'w3schools.com', 'mozilla.org', 'stackoverflow.com', 'microsoft.com'
];

const STOP = new Set(
  'the a an and or of to in for with on at by from is are our your we you this that it as be home about contact welcome best buy get learn'.split(' ')
);

const domainOf = u => {
  try {
    return new URL(u).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return null;
  }
};

const terms = t =>
  [...new Set((t || '').toLowerCase().match(/[a-z0-9]{3,}/g) || [])].filter(w => !STOP.has(w));

function extractProfile(html) {
  const $ = cheerio.load(html);
  const title = $('title').first().text().trim();
  const description = ($('meta[name=description]').attr('content') || '').trim();
  const headings = $('h1,h2').map((_, e) => $(e).text().trim()).get().filter(Boolean).slice(0, 10);
  const metaKw = ($('meta[name=keywords]').attr('content') || '').split(',').map(s => s.trim()).filter(Boolean);
  const freq = {};
  terms([title, description, ...headings].join(' ')).forEach(w => freq[w] = (freq[w] || 0) + 1);
  const kw = [...new Set([...metaKw.map(k => k.toLowerCase()), ...Object.keys(freq)])].slice(0, 15);
  
  // Clean raw body text
  $('script,style,noscript,nav,footer').remove();
  const bodyText = $('body').text().replace(/\s+/g, ' ').trim();

  return {
    title,
    description,
    headings,
    keywords: kw,
    body_sample: bodyText.slice(0, 1500),
    location: ($('meta[name="geo.placename"]').attr('content') || '') || null
  };
}

// Built-in fallback query builder
function buildQueries(p, max = 3) {
  const t = p.title.split(/[|\-–—:]/)[0].trim();
  const k = p.keywords.slice(0, 4).join(' ');
  return [...new Set([
    k,
    `${t} ${p.keywords.slice(0, 2).join(' ')}`.trim(),
    p.headings[0] || ''
  ].map(s => s.trim()).filter(s => s.length > 3))].slice(0, max);
}

// Fast heuristic relevance scoring fallback
function scoreRelevance(profile, r) {
  const pt = new Set(terms(profile.keywords.join(' ') + ' ' + profile.title));
  const rt = new Set(terms((r.title || '') + ' ' + (r.snippet || '')));
  const hit = [...pt].filter(w => rt.has(w));
  const score = Math.min(1, hit.length / Math.min(Math.max(pt.size, 1), 8));
  return { score: Math.round(score * 100) / 100, hit };
}

function filterResults(results, ownDomain, profile, minScore = 0.15) {
  const seen = new Set([ownDomain]);
  // Also block subdomains of own domain
  const ownParts = ownDomain ? ownDomain.split('.') : [];
  const ownRoot = ownParts.length > 2 ? ownParts.slice(-2).join('.') : ownDomain;

  const out = [];
  for (const r of results) {
    const d = domainOf(r.link || r.url);
    if (!d) continue;
    // Exclude own domain and subdomains
    if (d === ownDomain || d.endsWith('.' + ownDomain) || (ownRoot && (d === ownRoot || d.endsWith('.' + ownRoot)))) continue;
    // Exclude general search aggregators / social sites
    if (seen.has(d) || BLOCKED.some(b => d === b || d.endsWith('.' + b))) continue;

    const { score, hit } = scoreRelevance(profile, r);
    if (score < minScore) continue;
    seen.add(d);

    out.push({
      domain: d,
      url: r.link || r.url,
      name: r.title || d,
      snippet: r.snippet || '',
      query: r.query || '',
      source: r.source || 'SerpAPI',
      score,
      relevance_percentage: Math.round(score * 100),
      classification: 'DIRECT COMPETITOR', // Default heuristic
      reason: `Appeared in search results for "${r.query || ''}" and shares terms with your site: ${hit.slice(0, 6).join(', ')}. This is a potential SEO competitor, not a confirmed business competitor.`,
      industry: 'General',
      business_description: r.snippet || '',
      seo_strategy: null,
      actionable_takeaway: null
    });
  }
  return out.sort((a, b) => b.score - a.score);
}

async function searchSerp(query, key, location) {
  const r = await axios.get('https://serpapi.com/search.json', {
    params: {
      q: query,
      api_key: key,
      num: 10,
      ...(location ? { location } : {})
    },
    timeout: 15000
  });
  return (r.data.organic_results || []).map(o => ({
    link: o.link,
    title: o.title,
    snippet: o.snippet,
    query,
    source: 'SerpAPI (Google organic results)'
  }));
}

/**
 * Intelligent Competitor Discovery Engine
 * 1. Fetches website HTML and extracts content profile.
 * 2. Uses Gemini to analyze business identity (industry, offerings, target audience, commercial queries).
 * 3. Queries SerpAPI for real Google search competitors.
 * 4. Filters own domain, subdomains, and directories.
 * 5. Classifies every candidate into 6 categories with relevance percentages and takeaways.
 */
async function discover(url, serpKey, geminiKey) {
  const page = await safeGet(url);
  if (page.status >= 400) throw new Error('Your website returned HTTP ' + page.status);
  
  const profile = extractProfile(page.body);
  
  // Stage 1: Extract deep business profile & high-intent queries using Gemini
  let businessProfile = null;
  let queries = [];

  if (geminiKey) {
    try {
      businessProfile = await extractBusinessProfile(profile.body_sample, profile, geminiKey);
      if (businessProfile?.search_queries && businessProfile.search_queries.length > 0) {
        queries = businessProfile.search_queries.slice(0, 3);
      }
    } catch (bizErr) {
      console.warn('Gemini business profile fallback:', bizErr.message);
    }
  }

  // Fallback to heuristic query builder if needed
  if (!queries.length) {
    queries = buildQueries(profile);
  }
  if (!queries.length) throw new Error('Not enough content on your site to build search queries');

  // Stage 2: Query SerpAPI in parallel for authentic Google organic candidates
  const serpSettled = await Promise.allSettled(queries.map((q) => searchSerp(q, serpKey, profile.location)));
  let all = [];
  serpSettled.forEach((res, i) => {
    if (res.status === 'fulfilled') all = all.concat(res.value);
    else console.warn(`SerpAPI query "${queries[i]}" failed:`, res.reason?.message || res.reason);
  });

  const rawCandidates = filterResults(all, domainOf(url), profile);

  // Stage 3: AI 6-Category Competitor Classification with Gemini
  if (geminiKey && rawCandidates.length > 0) {
    try {
      const toClassify = rawCandidates.slice(0, 10);
      const combinedProfile = {
        ...profile,
        ...(businessProfile || {})
      };
      
      const classifiedList = await classifyDiscoveredCandidates(combinedProfile, toClassify, geminiKey);
      
      if (Array.isArray(classifiedList) && classifiedList.length > 0) {
        const classMap = new Map();
        classifiedList.forEach(item => {
          if (item.domain) classMap.set(item.domain.toLowerCase(), item);
        });

        rawCandidates.forEach(cand => {
          const match = classMap.get(cand.domain.toLowerCase());
          if (match) {
            cand.name = match.business_name || cand.name;
            cand.industry = match.industry || cand.industry;
            cand.business_description = match.business_description || cand.business_description;
            cand.classification = match.classification || 'DIRECT COMPETITOR';
            cand.relevance_percentage = typeof match.relevance_percentage === 'number' ? match.relevance_percentage : Math.round(cand.score * 100);
            cand.score = cand.relevance_percentage / 100;
            cand.reason = match.classification_reason || cand.reason;
            cand.seo_strategy = match.seo_strategy || null;
            cand.actionable_takeaway = match.actionable_takeaway || null;
            cand.source = 'SerpAPI + Google Gemini AI';
          }
        });

        // Sort direct and indirect competitors first by relevance
        rawCandidates.sort((a, b) => {
          const priority = {
            'DIRECT COMPETITOR': 1,
            'INDIRECT COMPETITOR': 2,
            'INDUSTRY PUBLICATION': 3,
            'BLOG / FORUM': 4,
            'REVIEW PLATFORM': 5,
            'NON-COMPETITOR': 6
          };
          const pA = priority[a.classification] || 99;
          const pB = priority[b.classification] || 99;
          if (pA !== pB) return pA - pB;
          return b.score - a.score;
        });
      }
    } catch (aiErr) {
      console.warn('Gemini classification fallback:', aiErr.message);
    }
  }

  return {
    profile,
    business_profile: businessProfile,
    queries,
    candidates: rawCandidates
  };
}

module.exports = {
  domainOf,
  extractProfile,
  buildQueries,
  scoreRelevance,
  filterResults,
  searchSerp,
  discover,
  BLOCKED
};
