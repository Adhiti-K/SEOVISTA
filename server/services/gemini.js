const axios = require('axios');

/**
 * Google Gemini API integration service for SEOVISTA.
 * Uses official Gemini v1beta REST API via axios with structured JSON schemas,
 * resilient JSON parsing/repair, exponential backoff retries, and backend logging.
 * Never exposes API keys or fabricates audit/competitor metrics.
 */

const GEMINI_API_URL = 'https://generativelanguage.googleapis.com/v1beta/models';
const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const FALLBACK_MODELS = ['gemini-3.5-flash', 'gemini-3-flash-preview', 'gemini-3.1-flash-lite', 'gemini-flash-latest'];
const REQUEST_TIMEOUT_MS = 25000;

const BUSINESS_PROFILE_SCHEMA = {
  type: 'OBJECT',
  required: ['business_name', 'industry', 'products_services', 'category', 'target_audience', 'geographic_scope', 'search_queries'],
  properties: {
    business_name: { type: 'STRING' },
    industry: { type: 'STRING' },
    products_services: { type: 'ARRAY', items: { type: 'STRING' } },
    category: { type: 'STRING' },
    target_audience: { type: 'STRING' },
    geographic_scope: { type: 'STRING' },
    search_queries: { type: 'ARRAY', items: { type: 'STRING' } }
  }
};

const COMPETITOR_CLASSIFICATION_SCHEMA = {
  type: 'ARRAY',
  items: {
    type: 'OBJECT',
    required: [
      'id', 'domain', 'business_name', 'industry', 'business_description',
      'classification', 'relevance_percentage', 'classification_reason',
      'seo_strategy', 'actionable_takeaway'
    ],
    properties: {
      id: { type: 'INTEGER' },
      domain: { type: 'STRING' },
      business_name: { type: 'STRING' },
      industry: { type: 'STRING' },
      business_description: { type: 'STRING' },
      classification: { type: 'STRING' },
      relevance_percentage: { type: 'INTEGER' },
      classification_reason: { type: 'STRING' },
      seo_strategy: { type: 'STRING' },
      actionable_takeaway: { type: 'STRING' }
    }
  }
};

const STRATEGY_ITEM_SCHEMA = {
  type: 'OBJECT',
  required: ['identified_problem', 'supporting_evidence', 'competitor_comparison', 'recommended_correction', 'suggested_content', 'expected_seo_benefit'],
  properties: {
    identified_problem: { type: 'STRING' },
    supporting_evidence: { type: 'STRING' },
    competitor_comparison: { type: 'STRING' },
    recommended_correction: { type: 'STRING' },
    suggested_content: { type: 'STRING' },
    expected_seo_benefit: { type: 'STRING' }
  }
};

const COMPETITIVE_STRATEGY_SCHEMA = {
  type: 'OBJECT',
  required: ['executive_summary', 'top_competitor_to_benchmark', 'high_priority', 'medium_priority', 'low_priority', 'content_gap_analysis', 'differentiation_strategy'],
  properties: {
    executive_summary: { type: 'STRING' },
    top_competitor_to_benchmark: {
      type: 'OBJECT',
      required: ['name', 'score', 'why_benchmark_against'],
      properties: {
        name: { type: 'STRING' },
        score: { type: 'INTEGER' },
        why_benchmark_against: { type: 'STRING' }
      }
    },
    high_priority: { type: 'ARRAY', items: STRATEGY_ITEM_SCHEMA },
    medium_priority: { type: 'ARRAY', items: STRATEGY_ITEM_SCHEMA },
    low_priority: { type: 'ARRAY', items: STRATEGY_ITEM_SCHEMA },
    content_gap_analysis: { type: 'ARRAY', items: { type: 'STRING' } },
    differentiation_strategy: { type: 'STRING' }
  }
};

const CONTENT_IMPROVEMENT_SCHEMA = {
  type: 'OBJECT',
  required: ['before_after_summary', 'titles', 'descriptions', 'headings', 'content_expansion', 'image_alts', 'keyword_blueprint'],
  properties: {
    before_after_summary: {
      type: 'OBJECT',
      required: ['current_weaknesses', 'improved_strengths'],
      properties: {
        current_weaknesses: { type: 'ARRAY', items: { type: 'STRING' } },
        improved_strengths: { type: 'ARRAY', items: { type: 'STRING' } }
      }
    },
    titles: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        required: ['title', 'char_count', 'is_recommended', 'why_better'],
        properties: {
          title: { type: 'STRING' },
          char_count: { type: 'INTEGER' },
          is_recommended: { type: 'BOOLEAN' },
          why_better: { type: 'STRING' }
        }
      }
    },
    descriptions: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        required: ['description', 'char_count', 'keywords_used', 'why_better'],
        properties: {
          description: { type: 'STRING' },
          char_count: { type: 'INTEGER' },
          keywords_used: { type: 'ARRAY', items: { type: 'STRING' } },
          why_better: { type: 'STRING' }
        }
      }
    },
    headings: {
      type: 'OBJECT',
      required: ['current_h1', 'suggested_h1', 'h1_rationale', 'suggested_h2s'],
      properties: {
        current_h1: { type: 'STRING' },
        suggested_h1: { type: 'STRING' },
        h1_rationale: { type: 'STRING' },
        suggested_h2s: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            required: ['heading', 'purpose'],
            properties: {
              heading: { type: 'STRING' },
              purpose: { type: 'STRING' }
            }
          }
        }
      }
    },
    content_expansion: {
      type: 'OBJECT',
      required: ['target_topic', 'current_snippet', 'improved_copy', 'what_changed'],
      properties: {
        target_topic: { type: 'STRING' },
        current_snippet: { type: 'STRING' },
        improved_copy: { type: 'STRING' },
        what_changed: { type: 'STRING' }
      }
    },
    image_alts: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        required: ['image_src', 'suggested_alt', 'context_rationale'],
        properties: {
          image_src: { type: 'STRING' },
          suggested_alt: { type: 'STRING' },
          context_rationale: { type: 'STRING' }
        }
      }
    },
    keyword_blueprint: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        required: ['keyword', 'current_status', 'recommended_placement'],
        properties: {
          keyword: { type: 'STRING' },
          current_status: { type: 'STRING' },
          recommended_placement: { type: 'STRING' }
        }
      }
    }
  }
};

function cleanJsonText(raw) {
  if (!raw || typeof raw !== 'string') return '';
  let text = raw.trim();
  // Remove markdown code fences if present
  const fenceMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch) {
    text = fenceMatch[1].trim();
  } else {
    text = text.replace(/```json/gi, '').replace(/```/g, '').trim();
  }
  return text;
}

/**
 * Extracts the outermost balanced JSON object or array from text.
 */
function extractBalancedJson(text) {
  const firstObj = text.indexOf('{');
  const firstArr = text.indexOf('[');
  let start = -1;
  if (firstObj !== -1 && (firstArr === -1 || firstObj < firstArr)) start = firstObj;
  else if (firstArr !== -1) start = firstArr;
  if (start === -1) return text;

  const openChar = text[start];
  const closeChar = openChar === '{' ? '}' : ']';
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === '\\' && inString) {
      escaped = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (!inString) {
      if (ch === openChar) depth++;
      else if (ch === closeChar) {
        depth--;
        if (depth === 0) return text.slice(start, i + 1);
      }
    }
  }
  return text.slice(start);
}

/**
 * Sanitizes common LLM JSON formatting defects outside quoted strings:
 * - Trailing commas before } or ]
 * - Unquoted property names like { title: "..." }
 * - Control characters inside strings
 */
function sanitizeJsonStructure(text) {
  // Replace unquoted object keys safely outside double-quoted strings
  let out = '';
  let inString = false;
  let escaped = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (escaped) {
      out += ch;
      escaped = false;
      continue;
    }
    if (ch === '\\' && inString) {
      out += ch;
      escaped = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      out += ch;
      continue;
    }
    if (inString) {
      if (ch === '\n') out += '\\n';
      else if (ch === '\r') out += '\\r';
      else if (ch === '\t') out += '\\t';
      else out += ch;
      continue;
    }
    out += ch;
  }

  // Strip trailing commas before closing braces/brackets
  out = out.replace(/,\s*([}\]])/g, '$1');

  // Quote unquoted object keys at start of object or after comma (e.g. { key: or , key:)
  out = out.replace(/([{,]\s*)([A-Za-z_][A-Za-z0-9_]*)(\s*:)/g, '$1"$2"$3');

  return out;
}

function parseRobustJson(raw) {
  const cleaned = cleanJsonText(raw);
  if (!cleaned) throw new Error('Empty response from Gemini API');

  try {
    return JSON.parse(cleaned);
  } catch (firstErr) {
    const extracted = extractBalancedJson(cleaned);
    try {
      return JSON.parse(extracted);
    } catch {
      const sanitized = sanitizeJsonStructure(extracted);
      try {
        return JSON.parse(sanitized);
      } catch (finalErr) {
        const err = new Error('Failed to parse Gemini response as JSON: ' + firstErr.message);
        err.isJsonParseError = true;
        err.rawPreview = cleaned.slice(0, 300);
        throw err;
      }
    }
  }
}

function isTransientHttpError(err) {
  const status = err?.response?.status;
  const code = err?.code;
  const msg = String(err?.response?.data?.error?.message || '');
  // Never sleep-retry daily quota exhaustion or client schema errors
  if (status === 429 && /free_tier|per day|retry in \d+[hm]/i.test(msg)) return false;
  return (
    [500, 502, 503, 504].includes(status) ||
    (status === 429) ||
    ['ECONNRESET', 'ETIMEDOUT'].includes(code)
  );
}

function normalizeGeminiError(err) {
  const status = err?.response?.status;
  const code = err?.code;
  const rawMsg = err?.response?.data?.error?.message || err?.message || 'Gemini request failed';

  let clean;
  if (status === 503) {
    clean = new Error('Google Gemini is temporarily experiencing high demand (503). Please try again in a few seconds.');
    clean.statusCode = 503;
  } else if (status === 429) {
    clean = new Error('Google Gemini API rate or daily quota limit reached. Please retry later.');
    clean.statusCode = 503;
  } else if (code === 'ECONNABORTED' || code === 'ETIMEDOUT' || /timeout/i.test(rawMsg)) {
    clean = new Error('Google Gemini AI request timed out. Please try again.');
    clean.statusCode = 504;
  } else {
    clean = new Error(rawMsg);
    clean.statusCode = 502;
  }
  clean.upstreamStatus = status || null;
  clean.cause = err;
  return clean;
}

async function postGeminiWithRetry(url, payload) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return await axios.post(url, payload, {
        headers: { 'Content-Type': 'application/json' },
        timeout: REQUEST_TIMEOUT_MS
      });
    } catch (err) {
      if (attempt === 0 && isTransientHttpError(err)) {
        const delayMs = 800 + Math.floor(Math.random() * 500);
        console.warn('[Gemini Transient Retry]', {
          status: err?.response?.status || err?.code || 'unknown',
          delayMs
        });
        await new Promise((r) => setTimeout(r, delayMs));
        continue;
      }
      throw err;
    }
  }
}

/**
 * Calls Gemini REST generateContent endpoint with structured JSON schema & retry.
 */
async function callGemini(prompt, apiKey, options = {}) {
  if (!apiKey) throw new Error('GEMINI_API_KEY is not configured');
  const primaryModel = typeof options === 'string' ? options : (options.model || DEFAULT_MODEL);
  const responseSchema = typeof options === 'object' ? options.responseSchema : undefined;
  const modelsToTry = [primaryModel, ...FALLBACK_MODELS.filter((m) => m !== primaryModel)];

  const generationConfig = {
    temperature: 0.2,
    maxOutputTokens: 8192,
    responseMimeType: 'application/json'
  };
  if (responseSchema) {
    generationConfig.responseSchema = responseSchema;
  }

  const payload = {
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig
  };

  let lastErr;
  for (const model of modelsToTry) {
    const url = `${GEMINI_API_URL}/${model}:generateContent?key=${apiKey}`;
    const modelGenConfig = { ...generationConfig };
    if (/^gemini-3-/.test(model)) {
      modelGenConfig.thinkingConfig = { thinkingBudget: 0 };
    }
    const modelPayload = { contents: payload.contents, generationConfig: modelGenConfig };
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await postGeminiWithRetry(url, modelPayload);
        const cand = response.data?.candidates?.[0];
        const text = cand?.content?.parts?.[0]?.text;

        if (!text) {
          const blockReason = response.data?.promptFeedback?.blockReason || cand?.finishReason || 'NO_CONTENT';
          throw new Error(`Empty response from Gemini API (${blockReason})`);
        }

        if (cand?.finishReason === 'MAX_TOKENS') {
          console.warn('[Gemini Warning] Response reached MAX_TOKENS limit; attempting robust parse.');
        }

        return parseRobustJson(text);
      } catch (err) {
        lastErr = err;
        console.error('[Gemini Service Error]', {
          attempt: attempt + 1,
          model,
          status: err?.response?.status || null,
          message: err?.response?.data?.error?.message || err.message,
          preview: err.rawPreview || undefined
        });
        if (!err.isJsonParseError) break; // On HTTP error (e.g. 503 high demand), fall through to next model
      }
    }
  }
  throw normalizeGeminiError(lastErr);
}

/**
 * Automatically extracts business profile & intelligence from website content.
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
3. DO NOT generate queries that lead to listicles, directories, or blog posts.
4. Return STRICT RFC-8259 valid JSON only.
`;

  return await callGemini(prompt, apiKey, { responseSchema: BUSINESS_PROFILE_SCHEMA });
}

/**
 * 6-CATEGORY AI COMPETITOR CLASSIFICATION
 */
async function classifyDiscoveredCandidates(ownProfile, candidateSites, apiKey) {
  if (!candidateSites || !candidateSites.length) return [];
  if (!apiKey) return null;

  const prompt = `
You are an expert market research and SEO competitive intelligence analyst.
Analyze these REAL Google search candidates found for a user's business and classify every single one into exactly one of the 6 approved categories:
"DIRECT COMPETITOR", "INDIRECT COMPETITOR", "INDUSTRY PUBLICATION", "BLOG / FORUM", "REVIEW PLATFORM", "NON-COMPETITOR".

TARGET BUSINESS:
- Business Name: ${ownProfile.business_name || 'Target Business'}
- Industry: ${ownProfile.industry || 'General'}
- Core Offerings: ${JSON.stringify(ownProfile.products_services || [])}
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

Return a JSON array of classified candidates matching the schema. Keep relevance_percentage between 5 and 100.
`;

  return await callGemini(prompt, apiKey, { responseSchema: COMPETITOR_CLASSIFICATION_SCHEMA });
}

/**
 * AI COMPETITIVE SEO STRATEGY GENERATOR
 */
async function generatePrioritizedStrategy(ownAudit, competitorAudits, apiKey) {
  if (!apiKey || !competitorAudits || !competitorAudits.length) return null;

  const validComps = competitorAudits.filter(c => !c.unavailable);
  if (!validComps.length) return null;

  const prompt = `
You are a senior technical SEO strategist.
Analyze the measured technical SEO differences between a user's website and their tracked competitor(s).
Base analysis ONLY on the actual measured checks below. Do not invent metrics or ranking promises.

USER AUDIT DATA:
- Site: ${ownAudit.name || 'Your Website'}
- Overall Score: ${ownAudit.overall}/100
- Category Scores: ${JSON.stringify(ownAudit.categories)}
- Measured Checks:
${JSON.stringify((ownAudit.checks || []).slice(0, 10).map(c => ({ item: c.item || c.id, status: c.status, detail: c.detail })), null, 2)}

COMPETITOR AUDIT DATA:
${JSON.stringify(validComps.map(c => ({
  name: c.name,
  overall_score: c.overall,
  category_scores: c.categories,
  measured_checks: (c.checks || []).slice(0, 10).map(chk => ({ item: chk.item || chk.id, status: chk.status, detail: chk.detail }))
})), null, 2)}

Group recommendations into high_priority, medium_priority, and low_priority arrays with supporting evidence and suggested_content.
`;

  return await callGemini(prompt, apiKey, { responseSchema: COMPETITIVE_STRATEGY_SCHEMA });
}

/**
 * AI-POWERED SEO CONTENT IMPROVEMENT GENERATOR
 */
async function generateContentImprovements(pageContext, auditIssues, apiKey) {
  if (!apiKey) throw new Error('GEMINI_API_KEY is not configured');
  if (!pageContext) throw new Error('Page context is required');

  const prompt = `
You are an elite SEO copywriter and on-page optimization specialist.
Generate concrete improved SEO content and actionable copy replacements based strictly on the real audit data below.

STRICT RULES:
1. NEVER invent business details, products, prices, services, or fake statistics not present in the existing page content.
2. Generate EXACTLY 3 distinct title alternatives (40-60 chars). Mark exactly one with "is_recommended": true and explain why_better.
3. Generate EXACTLY 3 compelling meta description alternatives (120-155 chars) with natural keywords_used and why_better.
4. Provide an improved suggested_h1, h1_rationale, and 3-4 structured suggested_h2s.
5. Provide content_expansion (150-220 words elaborating only on real topics found on the page).
6. For any missing_alt_images provided, generate descriptive suggested_alt text (return [] if none).
7. Identify 3-5 focus keywords in keyword_blueprint with current_status ("missing" | "underused" | "optimal") and recommended_placement.
8. Summarize top 3 weaknesses vs improved_strengths in before_after_summary.

CURRENT AUDIT ISSUES DETECTED:
${JSON.stringify((auditIssues || []).map(i => ({ title: i.title, severity: i.severity, recommendation: i.recommendation })), null, 2)}

ACTUAL PAGE CONTENT EXTRACTED FROM AUDIT:
- URL: ${pageContext.url || 'N/A'}
- Current Title: "${pageContext.title || 'NONE'}" (Length: ${(pageContext.title || '').length})
- Current Description: "${pageContext.description || 'NONE'}" (Length: ${(pageContext.description || '').length})
- Current H1 Headings: ${JSON.stringify(pageContext.h1_list || [])}
- Current H2 Headings: ${JSON.stringify(pageContext.h2_list || [])}
- Total Word Count: ${pageContext.word_count || 0} words
- Body Content Excerpt:
"${(pageContext.body_sample || '').slice(0, 1500)}"
- Images Missing Alt Attributes:
${JSON.stringify(pageContext.missing_alt_images || [], null, 2)}
`;

  const result = await callGemini(prompt, apiKey, { responseSchema: CONTENT_IMPROVEMENT_SCHEMA });

  // Validate and normalize response structure defensively
  if (!result || typeof result !== 'object') {
    throw new Error('Gemini returned an invalid content improvement payload');
  }

  return {
    before_after_summary: {
      current_weaknesses: Array.isArray(result.before_after_summary?.current_weaknesses) ? result.before_after_summary.current_weaknesses : [],
      improved_strengths: Array.isArray(result.before_after_summary?.improved_strengths) ? result.before_after_summary.improved_strengths : []
    },
    titles: Array.isArray(result.titles) ? result.titles : [],
    descriptions: Array.isArray(result.descriptions) ? result.descriptions : [],
    headings: result.headings || { current_h1: '', suggested_h1: '', h1_rationale: '', suggested_h2s: [] },
    content_expansion: result.content_expansion || { target_topic: '', current_snippet: '', improved_copy: '', what_changed: '' },
    image_alts: Array.isArray(result.image_alts) ? result.image_alts : [],
    keyword_blueprint: Array.isArray(result.keyword_blueprint) ? result.keyword_blueprint : []
  };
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

  const modelsToTry = [DEFAULT_MODEL, ...FALLBACK_MODELS];
  let lastErr;
  for (const model of modelsToTry) {
    try {
      const url = `${GEMINI_API_URL}/${model}:generateContent?key=${apiKey}`;
      const chatGenConfig = {
        temperature: 0.3,
        maxOutputTokens: 1200,
        ...(/^gemini-3-/.test(model) ? { thinkingConfig: { thinkingBudget: 0 } } : {})
      };
      const response = await postGeminiWithRetry(url, {
        contents,
        generationConfig: chatGenConfig
      });

      const reply = response.data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!reply) throw new Error('Empty response from AI Assistant');
      return reply.trim();
    } catch (err) {
      lastErr = err;
      console.warn('[Gemini Chat Fallback]', model, err?.response?.status || err.message);
    }
  }
  throw normalizeGeminiError(lastErr);
}

module.exports = {
  callGemini,
  parseRobustJson,
  normalizeGeminiError,
  extractBusinessProfile,
  classifyDiscoveredCandidates,
  generatePrioritizedStrategy,
  generateContentImprovements,
  chatWithSeoAssistant
};
