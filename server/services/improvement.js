function improvement(prev, curr, prevIssues = [], currIssues = []) {
  const prevScore = prev?.overall_score;
  const currScore = curr?.overall_score;
  const diff = prevScore != null && currScore != null ? currScore - prevScore : null;
  const cats = {};
  for (const k of Object.keys(curr.category_scores || {})) {
    const a = prev.category_scores?.[k];
    const b = curr.category_scores[k];
    cats[k] = a == null || b == null ? null : b - a;
  }
  const ps = new Set(prevIssues);
  const cs = new Set(currIssues);
  return {
    previous: prevScore ?? null,
    current: currScore ?? null,
    difference: diff,
    percent_change: diff != null && prevScore > 0 ? Math.round((diff / prevScore) * 1000) / 10 : null,
    category_changes: cats,
    resolved: prevIssues.filter((t) => !cs.has(t)),
    newly_detected: currIssues.filter((t) => !ps.has(t)),
    note: 'This is an internal technical SEO score. An improvement does not guarantee better Google rankings.'
  };
}
module.exports = { improvement };
