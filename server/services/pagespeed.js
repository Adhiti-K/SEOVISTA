const axios = require('axios');
const { assertSafeUrl } = require('./ssrf');

const PSI_ENDPOINT = 'https://www.googleapis.com/pagespeedonline/v5/runPagespeed';

const KEY_DIAGNOSTIC_IDS = [
  'largest-contentful-paint',
  'interaction-to-next-paint',
  'cumulative-layout-shift',
  'first-contentful-paint',
  'speed-index',
  'total-blocking-time',
  'render-blocking-resources',
  'unused-javascript',
  'unused-css-rules',
  'uses-optimized-images',
  'modern-image-formats',
  'uses-text-compression',
  'server-response-time'
];

function extractRecommendations(lhAudits = {}, strategy = 'mobile') {
  const recs = [];
  for (const id of KEY_DIAGNOSTIC_IDS) {
    const a = lhAudits[id];
    if (!a || a.score == null || a.score >= 0.9) continue;
    recs.push({
      id,
      strategy,
      title: a.title || id,
      description: String(a.description || '').replace(/\[Learn more\]\([^)]+\)/gi, '').trim(),
      displayValue: a.displayValue || null,
      score: Math.round(a.score * 100),
      severity: a.score < 0.5 ? 'high' : 'medium'
    });
  }
  return recs;
}

function parsePsiPayload(data, strategy) {
  const lh = data?.lighthouseResult || {};
  const cats = lh.categories || {};
  const audits = lh.audits || {};
  const field = data?.loadingExperience?.metrics || data?.originLoadingExperience?.metrics || null;

  const pct = (c) => (c?.score != null ? Math.round(c.score * 100) : null);
  const num = (id) => (audits[id]?.numericValue != null ? Math.round(audits[id].numericValue) : null);

  return {
    strategy,
    lighthouse_lab: {
      source: 'Google Lighthouse Lab Simulation (Synthetic)',
      lighthouse_version: lh.lighthouseVersion || null,
      performance_score: pct(cats.performance),
      accessibility_score: pct(cats.accessibility),
      best_practices_score: pct(cats['best-practices']),
      seo_score: pct(cats.seo),
      fcp_ms: num('first-contentful-paint'),
      lcp_ms: num('largest-contentful-paint'),
      tbt_ms: num('total-blocking-time'),
      inp_ms: num('interaction-to-next-paint'),
      cls: audits['cumulative-layout-shift']?.numericValue != null
        ? Math.round(audits['cumulative-layout-shift'].numericValue * 1000) / 1000
        : null,
      speed_index_ms: num('speed-index')
    },
    crux_field_data: field
      ? {
          source: 'Chrome User Experience Report (28-day Real-User Field Data)',
          overall_category: data?.loadingExperience?.overall_category || data?.originLoadingExperience?.overall_category || null,
          lcp_ms_p75: field.LARGEST_CONTENTFUL_PAINT_MS?.percentile ?? null,
          inp_ms_p75: field.INTERACTION_TO_NEXT_PAINT?.percentile ?? null,
          cls_p75: field.CUMULATIVE_LAYOUT_SHIFT_SCORE?.percentile != null
            ? field.CUMULATIVE_LAYOUT_SHIFT_SCORE.percentile / 100
            : null,
          fcp_ms_p75: field.FIRST_CONTENTFUL_PAINT_MS?.percentile ?? null,
          ttfb_ms_p75: field.EXPERIMENTAL_TIME_TO_FIRST_BYTE?.percentile ?? null
        }
      : {
          source: 'Chrome User Experience Report (Real-User Field Data)',
          available: false,
          note: 'Insufficient real-user CrUX traffic volume for this URL'
        },
    recommendations: extractRecommendations(audits, strategy)
  };
}

/**
 * Fetches genuine Google PageSpeed Insights v5 Lighthouse (Lab) and CrUX (Field) data
 * for mobile & desktop. Never fabricates metrics.
 */
async function runPageSpeed(url, apiKey) {
  await assertSafeUrl(url);

  const fetchStrategy = async (strategy) => {
    const params = new URLSearchParams({ url, strategy });
    for (const cat of ['performance', 'accessibility', 'best-practices', 'seo']) {
      params.append('category', cat);
    }
    if (apiKey) params.set('key', apiKey);

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await axios.get(`${PSI_ENDPOINT}?${params.toString()}`, { timeout: 45000 });
        return parsePsiPayload(res.data, strategy);
      } catch (err) {
        const status = err?.response?.status;
        const transient = status === 503 || ['ECONNRESET', 'ETIMEDOUT'].includes(err?.code);
        if (attempt === 0 && transient) {
          await new Promise((r) => setTimeout(r, 800));
          continue;
        }
        throw err;
      }
    }
  };

  try {
    const [mobileRes, desktopRes] = await Promise.allSettled([
      fetchStrategy('mobile'),
      fetchStrategy('desktop')
    ]);

    const mobile = mobileRes.status === 'fulfilled' ? mobileRes.value : null;
    const desktop = desktopRes.status === 'fulfilled' ? desktopRes.value : null;

    if (!mobile && !desktop) {
      const err = mobileRes.reason || desktopRes.reason;
      const status = err?.response?.status;
      const msg = err?.response?.data?.error?.message || err?.message || 'PageSpeed request failed';
      let reason = `PageSpeed Insights unavailable: ${msg}`;
      if (status === 429) {
        reason = apiKey
          ? 'Google PageSpeed Insights API key quota exceeded. Check Google Cloud quota settings.'
          : 'Google PageSpeed Insights public rate limit reached (configure PAGESPEED_API_KEY in backend .env for dedicated quota).';
      } else if (status === 400 || status === 403) {
        reason = `Google PageSpeed Insights key or permission error (${status}): ${msg}`;
      }
      return {
        available: false,
        url,
        fetched_at: new Date().toISOString(),
        recommendations: [],
        reason
      };
    }

    const recMap = new Map();
    for (const r of [...(mobile?.recommendations || []), ...(desktop?.recommendations || [])]) {
      if (!recMap.has(r.id)) recMap.set(r.id, r);
    }

    return {
      available: true,
      url,
      fetched_at: new Date().toISOString(),
      distinction_note: 'Laboratory Lighthouse metrics measure a single simulated load; CrUX field metrics reflect 28-day real-user telemetry.',
      mobile,
      desktop,
      recommendations: [...recMap.values()]
    };
  } catch (e) {
    return {
      available: false,
      url,
      fetched_at: new Date().toISOString(),
      recommendations: [],
      reason: `PageSpeed Insights unavailable: ${e.message}`
    };
  }
}

module.exports = { runPageSpeed, parsePsiPayload };
