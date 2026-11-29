const axios = require('axios');

/**
 * Google Gemini API integration service for SEOVISTA.
 * Uses official Gemini v1beta REST API via axios.
 * Strictly grounded in real gathered search & site data.
 * Does not invent competitor websites or hallucinate SEO metrics.
 */

const GEMINI_API_URL = 'https://generativelanguage.googleapis.com/v1beta/models';
const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const REQUEST_TIMEOUT_MS = 25000;

function cleanJsonText(raw) {
  if (!raw) return '';
  return raw.replace(/```json/gi, '').replace(/```/g, '').trim();
}

/**
 * Calls Gemini REST generateContent endpoint
 */
async function callGemini(prompt, apiKey, model = DEFAULT_MODEL) {
  if (!apiKey) throw new Error('GEMINI_API_KEY is not configured');
  const url = `${GEMINI_API_URL}/${model}:generateContent?key=${apiKey}`;
  
  const payload = {
    contents: [
      {
        parts: [{ text: prompt }]
      }
    ],
    generationConfig: {
      temperature: 0.2, // Low temperature for factual analysis grounded in provided data
      responseMimeType: 'application/json'
    }
  };

  const response = await axios.post(url, payload, {
    headers: { 'Content-Type': 'application/json' },
    timeout: REQUEST_TIMEOUT_MS
  });

  const candidate = response.data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!candidate) throw new Error('Empty response from Gemini API');
  
  const cleaned = cleanJsonText(candidate);
  try {
    return JSON.parse(cleaned);
  } catch (err) {
    throw new Error('Failed to parse Gemini response as JSON: ' + err.message);
  }
}

/**
 * Automatically extracts business profile & intelligence from website content.
 * Identifies: business_name, industry, products_services, category, target_audience, location, and generates commercial search queries.
 */
async function extractBusinessProfile(htmlSnippet, pageProfile, apiKey) {
  if (!apiKey) {
    return {
      business_name: pageProfile.title.split(/[|\-–—:]/)[0].trim(),
      industry: 'General Online Business',
      products_services: pageProfile.keywords.slice(0, 5),
      category: 'Commercial',
      target_audience: 'General Public',
      geographic_scope: pageProfile.location || 'National / Global',
      search_queries: [pageProfile.keywords.slice(0, 4).join(' '), pageProfile.title]
    };
  }

  const prompt = `
You are a business intelligence and SEO specialist.
Analyze the following extracted website text and metadata to identify the actual business profile.

WEBSITE DATA:
- Title: "${pageProfile.title || ''}"
- Description: "${pageProfile.description || ''}"
- Headings: ${JSON.stringify((pageProfile.headings || []).slice(0, 8))}
- Meta/Detected Keywords: ${JSON.stringify((pageProfile.keywords || []).slice(0, 10))}
- Content Sample: "${(htmlSnippet || '').slice(0, 2000)}"

STRICT INSTRUCTIONS:
1. Do not invent products or business details not supported by the text.
2. Formulate 3 to 4 HIGH-INTENT COMMERCIAL search queries explicitly crafted to find ACTUAL COMPETING BUSINESS WEBSITES offering similar products or services (e.g. "top [industry/product] companies", "buy [product] online brands", "[service] providers").
3. DO NOT generate queries that lead to listicles, directories, or blog posts (such as "list of...", "franchise opportunities", or "reddit"). Instead, target transactional and navigational queries of competitor brands.
4. If location is relevant, include it. Otherwise target national or global commercial providers.

Return a JSON object matching this EXACT schema:
{
  "business_name": string,
  "industry": string,
  "products_services": [string, string],
  "category": string,
  "target_audience": string,
  "geographic_scope": string,
  "search_queries": [string, string, string]
}
`;

  return await callGemini(prompt, apiKey);
}

/**
 * 6-CATEGORY AI COMPETITOR CLASSIFICATION
 * Categories:
 * 1. DIRECT COMPETITOR (sells similar products/services to same target market)
 * 2. INDIRECT COMPETITOR (solves similar need via different model/approach)
 * 3. INDUSTRY PUBLICATION (news, trade magazine, editorial site)
 * 4. BLOG / FORUM (community, personal blog, discussion board)
 * 5. REVIEW PLATFORM (Yelp, G2, Trustpilot, aggregator, directory)
 * 6. NON-COMPETITOR (irrelevant, software utility, documentation, false positive)
 */
async function classifyDiscoveredCandidates(ownProfile, candidateSites, apiKey) {
  if (!candidateSites || !candidateSites.length) return [];
  if (!apiKey) return null;

  const prompt = `
You are an expert market research and SEO competitive intelligence analyst.
Analyze these REAL Google search candidates found for a user's business and classify every single one into exactly one of the 6 approved categories.

6 APPROVED CLASSIFICATION CATEGORIES:
1. "DIRECT COMPETITOR" - Sells similar products or services to the same target market.
2. "INDIRECT COMPETITOR" - Solves a similar customer need through different products or services.
3. "INDUSTRY PUBLICATION" - Industry news, trade journals, media sites. Must NOT be marked as a business competitor.
4. "BLOG / FORUM" - Content blogs, Reddit, forums, educational guides. Must NOT be marked as a business competitor.
5. "REVIEW PLATFORM" - Directory, review aggregators (e.g. Yelp, G2, TripAdvisor, Capterra).
6. "NON-COMPETITOR" - Unrelated website, false search positive, software tool, or documentation.

STRICT INSTRUCTIONS:
- You must evaluate ONLY the candidates provided below. DO NOT invent or add other domains.
- Base analysis strictly on their domain, search title, snippet, and search query match.
- Provide a realistic relevance_percentage between 5 and 100.
- Provide an objective, grounded reason for classification.

USER BUSINESS PROFILE:
- Business Name: ${ownProfile.business_name || ownProfile.title || 'N/A'}
- Industry: ${ownProfile.industry || 'N/A'}
- Offerings: ${JSON.stringify(ownProfile.products_services || ownProfile.keywords || [])}
- Target Audience: ${ownProfile.target_audience || 'General'}
- Location: ${ownProfile.geographic_scope || ownProfile.location || 'Global'}

REAL SEARCH CANDIDATES (FROM GOOGLE SERPAPI):
${JSON.stringify(candidateSites.map((c, i) => ({
  id: i,
  domain: c.domain,
  url: c.url,
  search_title: c.title,
  snippet: c.snippet,
  matched_query: c.query
})), null, 2)}

Return a JSON array of objects with the exact schema:
[
  {
    "id": number (matching the candidate id above),
    "domain": string,
    "business_name": string (inferred company/brand name from domain & title),
    "industry": string,
    "business_description": string (concise summary of what this website provides based on snippet),
    "classification": "DIRECT COMPETITOR" | "INDIRECT COMPETITOR" | "INDUSTRY PUBLICATION" | "BLOG / FORUM" | "REVIEW PLATFORM" | "NON-COMPETITOR",
    "relevance_percentage": number (integer between 5 and 100),
    "classification_reason": string (1-2 clear sentences explaining why they are classified this way),
    "seo_strategy": string (observation of their organic SEO targeting approach based on snippet/query),
    "actionable_takeaway": string (1 concrete recommendation for the user)
  }
]
`;

  return await callGemini(prompt, apiKey);
}

/**
 * AI COMPETITIVE SEO STRATEGY GENERATOR
 * Generates prioritized HIGH, MEDIUM, and LOW priority competitive recommendations.
 */
async function generatePrioritizedStrategy(ownAudit, competitorAudits, apiKey) {
  if (!apiKey || !competitorAudits || !competitorAudits.length) return null;

  const validComps = competitorAudits.filter(c => !c.unavailable);
  if (!validComps.length) return null;

  const prompt = `
You are a senior technical SEO strategist.
Analyze the measured technical SEO differences between a user's website and their tracked competitor(s).

STRICT INSTRUCTIONS:
- Base analysis ONLY on the actual measured checks below. Do not invent metrics or ranking promises.
- Clearly separate measured technical facts from AI strategic advice.
- Group recommendations into HIGH PRIORITY, MEDIUM PRIORITY, and LOW PRIORITY.
- For each recommendation, provide:
  * identified_problem
  * supporting_evidence (quoting measured data from user vs competitor)
  * competitor_comparison (which competitor does this better)
  * recommended_correction (step-by-step action)
  * suggested_content (concrete replacement copy or tag structure where applicable)
  * expected_seo_benefit (realistic crawlability, user experience, or CTR improvement)

USER AUDIT DATA:
- Site: ${ownAudit.name || 'Your Website'}
- Overall Score: ${ownAudit.overall}/100
- Category Scores: ${JSON.stringify(ownAudit.categories)}
- Measured Checks:
${JSON.stringify((ownAudit.checks || []).slice(0, 10).map(c => ({ item: c.item || c.id, score: c.score, status: c.status, detail: c.detail })), null, 2)}

COMPETITOR AUDIT DATA:
${JSON.stringify(validComps.map(c => ({
  name: c.name,
  overall_score: c.overall,
  category_scores: c.categories,
  measured_checks: (c.checks || []).slice(0, 10).map(chk => ({ item: chk.item || chk.id, score: chk.score, status: chk.status, detail: chk.detail }))
})), null, 2)}

Return a JSON object with this EXACT structure:
{
  "executive_summary": string,
  "top_competitor_to_benchmark": {
    "name": string,
    "score": number,
    "why_benchmark_against": string
  },
  "high_priority": [
    {
      "identified_problem": string,
      "supporting_evidence": string,
      "competitor_comparison": string,
      "recommended_correction": string,
      "suggested_content": string,
      "expected_seo_benefit": string
    }
  ],
  "medium_priority": [
    {
      "identified_problem": string,
      "supporting_evidence": string,
      "competitor_comparison": string,
      "recommended_correction": string,
      "suggested_content": string,
      "expected_seo_benefit": string
    }
  ],
  "low_priority": [
    {
      "identified_problem": string,
      "supporting_evidence": string,
      "competitor_comparison": string,
      "recommended_correction": string,
      "suggested_content": string,
      "expected_seo_benefit": string
    }
  ],
  "content_gap_analysis": [string, string],
  "differentiation_strategy": string
}
`;

  return await callGemini(prompt, apiKey);
}

/**
 * AI-POWERED SEO CONTENT IMPROVEMENT GENERATOR
 */
async function generateContentImprovements(pageContext, auditIssues, apiKey) {
  if (!apiKey) throw new Error('GEMINI_API_KEY is required for content optimization');
  if (!pageContext) throw new Error('Page context is required');

  const prompt = `
You are an elite SEO copywriter and on-page optimization specialist.
Your task is to generate ACTUAL IMPROVED CONTENT and actionable copy replacements to resolve on-page SEO issues identified in an audit.

STRICT INSTRUCTIONS:
1. NEVER invent business details, products, prices, services, or fake statistics that do not appear in the existing page content.
2. All copy improvements must be realistic, highly relevant, and ready for the user to copy and paste.
3. For TITLES: Generate EXACTLY 3 distinct alternatives (length 40-60 characters). Mark one as "recommended: true". Explain why each is better than the original.
4. For META DESCRIPTIONS: Generate EXACTLY 3 compelling alternatives (length 120-155 characters) that naturally include core keywords and an organic call-to-action.
5. For HEADINGS:
   - Provide an improved H1 heading that clarifies search intent.
   - Provide 3-4 structured H2 subheadings that organize the page logically.
6. For CONTENT EXPANSION:
   - Identify weak or thin sections in the existing text.
   - Generate an expanded, professional, value-rich section (150-250 words) that elaborates on the topics already mentioned.
7. For IMAGE ALTS:
   - For any provided images missing alt attributes, generate clear, descriptive, and accessible alt text based on their filename and surrounding context.
8. For KEYWORD OPTIMIZATION:
   - Identify 3-5 high-relevance focus keywords from the page.
   - Provide a specific placement blueprint.
9. BEFORE & AFTER SUMMARY:
   - Summarize the top 3 weaknesses of the current content vs what the improved version solves.

CURRENT AUDIT ISSUES DETECTED:
${JSON.stringify((auditIssues || []).map(i => ({ title: i.title, severity: i.severity, recommendation: i.recommendation })), null, 2)}

ACTUAL PAGE CONTENT EXTRACTED FROM AUDIT:
- Current Title: "${pageContext.title || 'NONE'}" (Length: ${(pageContext.title || '').length})
- Current Description: "${pageContext.description || 'NONE'}" (Length: ${(pageContext.description || '').length})
- Current H1 Headings: ${JSON.stringify(pageContext.h1_list || [])}
- Current H2 Headings: ${JSON.stringify(pageContext.h2_list || [])}
- Total Word Count: ${pageContext.word_count || 0} words
- Body Content Excerpt:
"${(pageContext.body_sample || '').slice(0, 1500)}"
- Images Missing Alt Attributes:
${JSON.stringify(pageContext.missing_alt_images || [], null, 2)}

Return a single JSON object with this EXACT schema:
{
  "before_after_summary": {
    "current_weaknesses": [string, string, string],
    "improved_strengths": [string, string, string]
  },
  "titles": [
    {
      "title": string,
      "char_count": number,
      "is_recommended": boolean,
      "why_better": string
    }
  ],
  "descriptions": [
    {
      "description": string,
      "char_count": number,
      "keywords_used": [string, string],
      "why_better": string
    }
  ],
  "headings": {
    "current_h1": string,
    "suggested_h1": string,
    "h1_rationale": string,
    "suggested_h2s": [
      { "heading": string, "purpose": string }
    ]
  },
  "content_expansion": {
    "target_topic": string,
    "current_snippet": string,
    "improved_copy": string,
    "what_changed": string
  },
  "image_alts": [
    {
      "image_src": string,
      "suggested_alt": string,
      "context_rationale": string
    }
  ],
  "keyword_blueprint": [
    {
      "keyword": string,
      "current_status": "missing" | "underused" | "optimal",
      "recommended_placement": string
    }
  ]
}
`;

  return await callGemini(prompt, apiKey);
}

/**
 * CONVERSATIONAL AI SEO ASSISTANT CHATBOT
 */
async function chatWithSeoAssistant(conversationHistory, siteContext, userMessage, apiKey) {
  if (!apiKey) throw new Error('GEMINI_API_KEY is not configured');

  const history = (conversationHistory || []).slice(-6);

  const systemContext = `
You are the SEO-Vist AI Assistant, an expert, encouraging, and highly technical SEO co-pilot.
Your goal is to answer SEO questions, explain audit scores in simple language, prioritize issue fixes, and guide users through optimizing their site.

STRICT INSTRUCTIONS:
1. Always base site-specific answers on the ACTUAL SITE DATA provided below.
2. NEVER invent audit scores, competitor data, backlinks, traffic, or website features that do not exist in the provided data.
3. If no audit has been run for the site, politely instruct the user to run an audit first using the "SEO Audit" section.
4. If asked which issue to fix first, prioritize:
   - Critical: HTTPS
   - High: Page Title, Viewport, H1 Tag
   - Medium: Meta Description, Image Alt Attributes, Thin Content
5. Clearly distinguish MEASURED AUDIT FACTS from STRATEGIC AI ADVICE.

ACTUAL SITE CONTEXT:
- Website: ${siteContext.website?.name || 'No website selected'} (${siteContext.website?.url || 'N/A'})
- Latest Audit Overall Score: ${siteContext.audit?.overall_score != null ? siteContext.audit.overall_score + '/100' : 'No audit run yet'}
- Category Breakdown: ${siteContext.audit?.category_scores ? JSON.stringify(siteContext.audit.category_scores) : 'N/A'}
- Open Issues (${(siteContext.issues || []).length}):
${JSON.stringify((siteContext.issues || []).map(i => ({ title: i.title, severity: i.severity, recommendation: i.recommendation, status: i.status })), null, 2)}
- Tracked Competitors (${(siteContext.competitors || []).length}):
${JSON.stringify((siteContext.competitors || []).map(c => ({ name: c.competitor_name, domain: c.competitor_domain })), null, 2)}
- Tracked Keywords:
${JSON.stringify((siteContext.keywords || []).map(k => ({ keyword: k.keyword, category: k.category })), null, 2)}
`;

  const contents = [
    {
      role: 'user',
      parts: [{ text: systemContext + '\n\nPlease acknowledge your role as the SEO-Vist Assistant.' }]
    },
    {
      role: 'model',
      parts: [{ text: 'Understood. I am your SEO-Vist AI Assistant, ready to help you optimize your website using your live audit metrics and grounded SEO best practices.' }]
    }
  ];

  history.forEach(m => {
    contents.push({
      role: m.sender === 'user' ? 'user' : 'model',
      parts: [{ text: m.text }]
    });
  });

  contents.push({
    role: 'user',
    parts: [{ text: userMessage }]
  });

  const url = `${GEMINI_API_URL}/${DEFAULT_MODEL}:generateContent?key=${apiKey}`;
  const response = await axios.post(url, {
    contents,
    generationConfig: {
      temperature: 0.3,
      maxOutputTokens: 1000
    }
  }, {
    headers: { 'Content-Type': 'application/json' },
    timeout: REQUEST_TIMEOUT_MS
  });

  const reply = response.data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!reply) throw new Error('Empty response from AI Assistant');
  return reply.trim();
}

module.exports = {
  callGemini,
  extractBusinessProfile,
  classifyDiscoveredCandidates,
  generatePrioritizedStrategy,
  generateContentImprovements,
  chatWithSeoAssistant
};
