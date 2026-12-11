const LABEL = {
  title: 'Title tag',
  description: 'Meta description',
  h1: 'H1 heading',
  alt: 'Image alt text',
  https: 'HTTPS',
  viewport: 'Mobile viewport',
  canonical: 'Canonical tag',
  robots_txt: 'robots.txt',
  sitemap: 'XML sitemap',
  links: 'Link health (HTML)',
  content: 'Content length'
};

const good = (s) => s === 'pass';
const bad = (s) => s === 'fail' || s === 'warn';

function compare(own, comps) {
  const ids = Object.keys(LABEL);
  const table = ids.map((id) => ({
    id,
    label: LABEL[id],
    own: (own.checks.find((c) => c.id === id) || {}).status || 'na',
    competitors: comps.map((c) =>
      c.unavailable || c.audit_status === 'NOT AUDITABLE'
        ? 'unavailable'
        : ((c.checks || []).find((x) => x.id === id) || {}).status || 'na'
    )
  }));

  const insights = [];
  comps.forEach((c) => {
    if (c.unavailable || c.overall == null || c.audit_status === 'NOT AUDITABLE') {
      insights.push(`${c.name} could not be analysed (${c.reason || 'restricted/not auditable'}). This is not counted as an SEO failure.`);
      return;
    }
    if (own.overall != null) {
      if (own.overall < c.overall) insights.push(`Your website has a lower technical SEO score than ${c.name} (${own.overall} vs ${c.overall}).`);
      else if (own.overall > c.overall) insights.push(`Your website has a higher technical SEO score than ${c.name} (${own.overall} vs ${c.overall}).`);
    }
    ids.forEach((id) => {
      const o = own.checks.find((x) => x.id === id);
      const k = (c.checks || []).find((x) => x.id === id);
      if (o && k && bad(o.status) && good(k.status)) {
        insights.push(`${c.name} passes the ${LABEL[id]} check; yours does not. Prioritise improving it.`);
      }
    });
  });

  if (own.checks.find((c) => c.id === 'alt' && c.status === 'fail')) {
    insights.push('Your website has missing image alt attributes.');
  }
  return {
    table,
    insights: [...new Set(insights)],
    unavailable_metrics: ['broken_links (not compared in this version)', 'traffic', 'rankings', 'backlinks', 'search volume'],
    note: 'Technical SEO comparison only. A higher score does not guarantee better rankings.'
  };
}

module.exports = { compare, LABEL };
