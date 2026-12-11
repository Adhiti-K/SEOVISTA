const axios = require('axios');

/**
 * Queries SerpAPI Google Organic Search to discover genuine related searches,
 * People Also Ask questions, and ranking competitor snippets without fabricating
 * search volume, difficulty, or CPC metrics.
 */
async function researchKeywords(seedKeyword, websiteContext, serpKey) {
  if (!serpKey) {
    throw new Error('Keyword discovery requires SERPAPI_API_KEY configured in the backend environment');
  }

  const query = (seedKeyword || '').trim();
  if (!query || query.length > 100) {
    throw new Error('Seed keyword required (1-100 chars)');
  }

  const r = await axios.get('https://serpapi.com/search.json', {
    params: {
      q: query,
      api_key: serpKey,
      num: 10
    },
    timeout: 15000
  });

  const data = r.data || {};
  const corpus = [
    websiteContext?.name || '',
    websiteContext?.title || '',
    websiteContext?.description || '',
    ...(websiteContext?.h1_list || [])
  ]
    .join(' ')
    .toLowerCase();

  const scoreRelevance = (term) => {
    const tokens = String(term || '')
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length > 2);
    if (!tokens.length || !corpus.trim()) return 'Related to seed query';
    const hits = tokens.filter((t) => corpus.includes(t));
    if (hits.length >= Math.max(2, Math.ceil(tokens.length / 2))) return 'High site alignment';
    if (hits.length >= 1) return 'Partial site alignment';
    return 'Expansion / content gap opportunity';
  };

  const relatedSearches = (data.related_searches || [])
    .map((item) => item.query)
    .filter(Boolean)
    .slice(0, 12)
    .map((term) => ({
      keyword: term,
      source: 'Google Related Searches (SerpAPI)',
      relevance: scoreRelevance(term),
      search_volume: null,
      keyword_difficulty: null,
      cpc: null
    }));

  const relatedQuestions = (data.related_questions || [])
    .map((item) => item.question)
    .filter(Boolean)
    .slice(0, 8)
    .map((question) => ({
      question,
      source: 'People Also Ask (SerpAPI)',
      relevance: scoreRelevance(question)
    }));

  const organicResults = (data.organic_results || [])
    .slice(0, 8)
    .map((o, idx) => ({
      position: o.position || idx + 1,
      title: o.title || '',
      link: o.link || '',
      domain: (() => {
        try {
          return new URL(o.link).hostname.replace(/^www\./, '');
        } catch {
          return '';
        }
      })(),
      snippet: o.snippet || ''
    }));

  return {
    seed_keyword: query,
    provider: 'SerpAPI Google Search',
    related_searches: relatedSearches,
    related_questions: relatedQuestions,
    organic_results: organicResults,
    unavailable_metrics: [
      'Monthly search volume (unavailable via Google Organic SerpAPI)',
      'Keyword difficulty score (unavailable)',
      'CPC / ad bid estimate (unavailable)'
    ]
  };
}

module.exports = { researchKeywords };
