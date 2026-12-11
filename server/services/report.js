const { jsPDF } = require('jspdf');

function buildReport({ website, audit, issues = [], links = [], performanceAudit = null, comparison, improvement }) {
  const d = new jsPDF();
  let y = 20;
  const W = 180;

  const need = (n) => {
    if (y + n > 280) {
      d.addPage();
      y = 20;
    }
  };
  const h = (t) => {
    need(14);
    y += 4;
    d.setFontSize(12).setFont('helvetica', 'bold').setTextColor(40, 40, 120).text(t, 15, y);
    y += 6.5;
    d.setTextColor(0);
  };
  const p = (t, s = 9.5) => {
    d.setFontSize(s).setFont('helvetica', 'normal');
    for (const l of d.splitTextToSize(String(t), W)) {
      need(6);
      d.text(l, 15, y);
      y += 5;
    }
  };

  // SEOVISTA Brand Header
  d.setFillColor(16, 26, 44).rect(0, 0, 210, 28, 'F');
  d.setTextColor(34, 211, 238).setFontSize(20).setFont('helvetica', 'bold').text('SEOVISTA', 15, 17);
  d.setTextColor(248, 250, 252).setFontSize(10).setFont('helvetica', 'normal').text('SEO Intelligence & Website Optimization Report', 112, 17);
  d.setTextColor(0);
  y = 38;

  // 1. Website Information & Date
  p(`Website: ${website.name}`, 11.5);
  p(`Target URL: ${website.url}`);
  p(`Audit Date: ${new Date(audit.created_at).toLocaleString()}`);
  p(`Report Generated: ${new Date().toLocaleString()}`);
  p(`Audit Status: ${audit.audit_status || 'COMPLETE AUDIT'}${audit.coverage_pct != null ? ` (${audit.coverage_pct}% coverage)` : ''}`);
  if (audit.page_context?.site_type) p(`Detected Architecture: ${audit.page_context.site_type}`);

  // 2. SEO Audit Score & Category Scores
  h(
    audit.overall_score != null
      ? `Overall Internal SEO Score: ${audit.overall_score}/100${audit.audit_status === 'PARTIAL AUDIT' ? ' (Partial Audit Score)' : ''}`
      : `Overall Internal SEO Score: Not Auditable (${audit.audit_status || 'Insufficient Reliable Data'})`
  );
  p(
    audit.scoring_breakdown?.formula ||
      'SEOVISTA internal weighted technical score. Not Tested checks are excluded from scoring denominators.',
    8.5
  );
  for (const [k, v] of Object.entries(audit.category_scores || {})) {
    p(`- ${k}: ${v == null ? 'Not Tested (unavailable)' : `${v}/100`}`);
  }

  const checks = Array.isArray(audit.results) ? audit.results : [];
  const fmtChecks = (title, filterFn) => {
    h(title);
    const list = checks.filter(filterFn);
    if (!list.length) p('None evaluated');
    else list.forEach((c) => p(`- ${c.id} [${String(c.status).toUpperCase()}]: ${c.detail || 'Verified'}`));
  };

  // 3-6. Technical SEO, Meta Tags, Headings, Images
  fmtChecks('Technical SEO Findings', (c) => c.category === 'technical');
  fmtChecks('Meta Tag & On-Page Analysis', (c) => c.category === 'metadata');
  fmtChecks('Heading & Content Analysis', (c) => c.category === 'headings' || c.category === 'content');
  fmtChecks('Image Optimization', (c) => c.category === 'images');

  const limitations = audit.crawl_limitations || audit.page_context?.crawl_limitations || [];
  if (limitations.length) {
    h('Crawl Limitations');
    limitations.forEach((l) => p(`- ${l}`));
  }

  // 7. Broken Link Results
  h('Broken Link Results');
  if (!links.length) {
    p('No broken link scan results stored yet for this website.');
  } else {
    const broken = links.filter((l) => l.category === 'confirmed_broken' || l.category === 'server_error');
    const working = links.filter((l) => l.category === 'working').length;
    p(`Scanned ${links.length} link(s): ${working} working, ${broken.length} broken/error, ${links.length - working - broken.length} redirected/blocked/timeout.`);
    broken.slice(0, 15).forEach((b) => p(`- [HTTP ${b.status_code || b.category}] ${b.url} (Source: ${b.source_page || website.url})`, 8.8));
  }

  // 8. Performance Metrics (Server Telemetry + Dedicated PageSpeed Analysis)
  h('Performance Metrics');
  const perf = audit.performance_metrics || null;
  if (perf) {
    p(
      `Server Telemetry: HTTP ${perf.http_status ?? 'Skipped'}, TTFB ${perf.response_time_ms ?? 'N/A'}ms, HTML ${perf.html_size_kb ?? 'N/A'}KB (${perf.measured_scope || 'server-side only'}).`
    );
  }
  const psi = performanceAudit || (perf?.pagespeed?.available ? {
    available: perf.pagespeed.available,
    mobile_data: perf.pagespeed.mobile,
    desktop_data: perf.pagespeed.desktop,
    recommendations: perf.pagespeed.recommendations
  } : null);
  if (psi?.available && psi.mobile_data?.lighthouse_lab) {
    const ml = psi.mobile_data.lighthouse_lab;
    p(
      `PageSpeed Mobile (Lighthouse Lab): Performance ${ml.performance_score ?? 'N/A'}, Accessibility ${ml.accessibility_score ?? 'N/A'}, Best Practices ${ml.best_practices_score ?? 'N/A'}, SEO ${ml.seo_score ?? 'N/A'} | LCP ${ml.lcp_ms ?? 'N/A'}ms, CLS ${ml.cls ?? 'N/A'}, FCP ${ml.fcp_ms ?? 'N/A'}ms.`
    );
    if (psi.desktop_data?.lighthouse_lab) {
      const dl = psi.desktop_data.lighthouse_lab;
      p(
        `PageSpeed Desktop (Lighthouse Lab): Performance ${dl.performance_score ?? 'N/A'}, Accessibility ${dl.accessibility_score ?? 'N/A'}, Best Practices ${dl.best_practices_score ?? 'N/A'}, SEO ${dl.seo_score ?? 'N/A'}.`
      );
    }
  } else {
    p(`PageSpeed Insights: ${psi?.unavailable_reason || 'Not measured yet or API rate-limited.'}`, 8.8);
  }

  // 9. Competitor Comparison
  if (comparison) {
    h('Competitor Comparison');
    (comparison.insights || []).forEach((t) => p('- ' + t));
  }

  // 10. Unified SEO Issues
  h('SEO Issues & Remediation Status');
  const pri = issues.filter((i) => ['critical', 'high'].includes(i.severity));
  p(`${issues.length} issue(s) recorded (${pri.length} critical/high).`);
  if (!issues.length) {
    p('No issues flagged for reliably tested checks.');
  } else {
    issues.slice(0, 30).forEach((i) => {
      const stLabel = i.status === 'open' ? 'PENDING' : String(i.status || 'pending').toUpperCase();
      p(`[P${i.priority || 3} · ${String(i.severity || 'low').toUpperCase()} · ${stLabel} · ${i.source || 'seo'}] ${i.title}`);
      if (i.description) p(`  Finding: ${i.description}`, 8.8);
      if (i.recommendation) p(`  Fix: ${i.recommendation}`, 8.8);
    });
  }

  // 11. AI Recommendations
  if (audit.ai_improvements?.titles?.length) {
    h('AI Content Studio Recommendations (Gemini)');
    p(`Suggested Title: ${audit.ai_improvements.titles[0].title}`);
    if (audit.ai_improvements.descriptions?.[0]?.description) {
      p(`Suggested Meta Description: ${audit.ai_improvements.descriptions[0].description}`);
    }
    if (audit.ai_improvements.headings?.suggested_h1) {
      p(`Suggested H1: ${audit.ai_improvements.headings.suggested_h1}`);
    }
  }

  if (improvement) {
    h('Historical Score Progress');
    if (improvement.previous != null && improvement.current != null) {
      p(`Previous ${improvement.previous} -> Current ${improvement.current} (${improvement.difference >= 0 ? '+' : ''}${improvement.difference}).`);
    } else {
      p('Overall score delta unavailable (one or more audits Not Auditable).');
    }
  }

  const n = d.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    d.setPage(i);
    d.setFontSize(8).setTextColor(120).text(`SEOVISTA - page ${i} of ${n}`, 105, 291, { align: 'center' });
  }
  return Buffer.from(d.output('arraybuffer'));
}

module.exports = { buildReport };
