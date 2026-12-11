const WEIGHTS = {
  metadata: 25,
  headings: 15,
  images: 15,
  technical: 25,
  links: 10,
  content: 10
};

const PTS = { pass: 1, warn: 0.5, fail: 0 };

/**
 * Computes reproducible weighted SEO scores across categories while excluding 'na' (NOT TESTED)
 * checks from applicable denominators and capturing explicit per-check deductions.
 */
function score(checks, weights = WEIGHTS) {
  const categories = {};
  const categoryDetails = {};
  const deductions = [];
  let totalWeight = 0;
  let totalPoints = 0;

  let passed = 0;
  let warned = 0;
  let failed = 0;
  let notTested = 0;

  for (const c of checks) {
    if (c.status === 'pass') passed++;
    else if (c.status === 'warn') warned++;
    else if (c.status === 'fail') failed++;
    else notTested++;
  }

  const attempted = checks.length;
  const completed = passed + warned + failed;
  const coverage_pct = attempted ? Math.round((completed / attempted) * 100) : 0;

  for (const k of Object.keys(weights)) {
    const applicable = checks.filter((c) => c.category === k && c.status !== 'na');
    const unavailable = checks.filter((c) => c.category === k && c.status === 'na');

    if (!applicable.length) {
      categories[k] = null;
      categoryDetails[k] = {
        score: null,
        applicable_checks: 0,
        not_tested_checks: unavailable.length,
        weight: weights[k]
      };
      continue;
    }

    const catWeightSum = applicable.reduce((sum, c) => sum + (Number(c.weight) > 0 ? Number(c.weight) : 1), 0);
    const catEarned = applicable.reduce((sum, c) => {
      const w = Number(c.weight) > 0 ? Number(c.weight) : 1;
      return sum + (PTS[c.status] ?? 0) * w;
    }, 0);

    const ratio = catWeightSum > 0 ? catEarned / catWeightSum : 0;
    const catScore = Math.round(ratio * 100);
    categories[k] = catScore;
    categoryDetails[k] = {
      score: catScore,
      applicable_checks: applicable.length,
      not_tested_checks: unavailable.length,
      weight: weights[k]
    };

    totalWeight += weights[k];
    totalPoints += ratio * weights[k];

    for (const c of applicable) {
      if (c.status === 'warn' || c.status === 'fail') {
        const w = Number(c.weight) > 0 ? Number(c.weight) : 1;
        const lostFraction = 1 - (PTS[c.status] ?? 0);
        const catPointsLost = Math.round((lostFraction * w / catWeightSum) * 100);
        deductions.push({
          id: c.id,
          category: k,
          status: c.status,
          category_points_lost: catPointsLost,
          reason: c.detail || (c.status === 'fail' ? 'Check failed' : 'Partial optimization warning'),
          evidence: c.evidence || c.detail || null
        });
      }
    }
  }

  const overall = totalWeight ? Math.round((totalPoints / totalWeight) * 100) : null;

  return {
    overall,
    categories,
    breakdown: {
      formula: 'Weighted category average of applicable checks (PASS=1.0, WARN=0.5, FAIL=0.0; NOT TESTED excluded from denominator)',
      applicable_weight_total: totalWeight,
      coverage_pct,
      counts: {
        attempted,
        completed,
        passed,
        warned,
        failed,
        not_tested: notTested
      },
      categories: categoryDetails,
      deductions
    }
  };
}

module.exports = { score, WEIGHTS };
