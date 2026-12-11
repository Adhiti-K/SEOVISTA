const db = require('../config/db');
const { auditUrl } = require('./analyzer');
const { syncWebsiteIssues } = require('./issues');

let pollTimer = null;

function computeNextRunExpr(frequency) {
  return frequency === 'daily' ? "now() + interval '1 day'" : "now() + interval '7 days'";
}

/**
 * Cleans up orphaned 'running' jobs left behind by crashes/restarts.
 */
async function recoverStaleJobs() {
  try {
    await db.query(`
      UPDATE monitoring_jobs
      SET status = 'failed', finished_at = now(), error = 'Recovered stale running job after restart'
      WHERE status = 'running' AND started_at < now() - interval '15 minutes'
    `);
  } catch (e) {
    console.warn('[Monitor Recovery Warning]', e.message);
  }
}

/**
 * Executes a single monitored SEO scan for a website with DB-enforced concurrency lock.
 */
async function runWebsiteMonitoringCheck(websiteId, { userId = null, trigger = 'schedule' } = {}) {
  let jobId = null;
  try {
    const j = await db.query(
      `INSERT INTO monitoring_jobs(website_id, status) VALUES($1, 'running') RETURNING id`,
      [websiteId]
    );
    jobId = j.rows[0]?.id;
  } catch (e) {
    if (e.code === '23505') {
      return { skipped: true, reason: 'Monitoring job already running for this website' };
    }
    throw e;
  }

  try {
    const siteRes = await db.query(
      userId
        ? 'SELECT * FROM websites WHERE id = $1 AND user_id = $2'
        : 'SELECT * FROM websites WHERE id = $1',
      userId ? [websiteId, userId] : [websiteId]
    );
    const site = siteRes.rows[0];
    if (!site) throw new Error('Website not found');

    const prevAudit = (
      await db.query(
        'SELECT id, overall_score FROM seo_audits WHERE website_id = $1 ORDER BY created_at DESC LIMIT 1',
        [site.id]
      )
    ).rows[0];

    const kwRes = await db.query('SELECT keyword FROM keywords WHERE website_id = $1 LIMIT 20', [site.id]);
    const targetKeywords = kwRes.rows.map((k) => k.keyword);

    const res = await auditUrl(site.url, { targetKeywords });

    const newAudit = (
      await db.query(
        `INSERT INTO seo_audits(
          website_id, overall_score, category_scores, results, page_context,
          scoring_breakdown, crawl_limitations, performance_metrics,
          audit_status, coverage_pct, extraction_completeness
        ) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
        [
          site.id,
          res.overall,
          res.categories,
          JSON.stringify(res.checks),
          JSON.stringify(res.page_context || null),
          JSON.stringify(res.scoring_breakdown || null),
          JSON.stringify(res.crawl_limitations || []),
          JSON.stringify(res.performance_metrics || null),
          res.audit_status || 'COMPLETE AUDIT',
          res.coverage_pct ?? null,
          res.extraction_completeness || 'complete'
        ]
      )
    ).rows[0];

    const { newlyDetected, autoResolved } = await syncWebsiteIssues({
      websiteId: site.id,
      userId: site.user_id,
      auditId: newAudit.id,
      source: 'seo',
      detectedIssues: res.issues || [],
      autoResolveMissing: res.audit_status !== 'NOT AUDITABLE',
      actor: `monitoring:${trigger}`
    });

    const prevScore = prevAudit?.overall_score ?? null;
    const newScore = newAudit.overall_score ?? null;
    const scoreChange = prevScore != null && newScore != null ? newScore - prevScore : null;

    const summary =
      newAudit.audit_status === 'NOT AUDITABLE'
        ? `Audit marked ${newAudit.audit_status} (${res.crawl_limitations?.[0] || 'Crawl restricted'}).`
        : scoreChange != null
        ? `Score ${prevScore} → ${newScore} (${scoreChange >= 0 ? '+' : ''}${scoreChange}); ${autoResolved.length} resolved, ${newlyDetected.length} new issue(s).`
        : `Baseline score ${newScore}/100 recorded; ${newlyDetected.length} issue(s) tracked.`;

    const hist = (
      await db.query(
        `INSERT INTO monitoring_history(
          website_id, user_id, audit_id, previous_audit_id,
          score_before, score_after, score_change,
          resolved_count, new_issues_count, resolved_issues, new_issues, summary, status
        ) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'completed') RETURNING *`,
        [
          site.id,
          site.user_id,
          newAudit.id,
          prevAudit?.id || null,
          prevScore,
          newScore,
          scoreChange,
          autoResolved.length,
          newlyDetected.length,
          JSON.stringify(autoResolved),
          JSON.stringify(newlyDetected),
          summary
        ]
      )
    ).rows[0];

    // Update settings timestamps cleanly if monitoring is configured
    const existingCfg = (
      await db.query('SELECT frequency FROM seo_monitoring_settings WHERE website_id = $1', [site.id])
    ).rows[0];
    const freq = existingCfg?.frequency || 'weekly';

    await db.query(
      `UPDATE seo_monitoring_settings
       SET last_run_at = now(), next_run_at = ${computeNextRunExpr(freq)}, last_status = 'completed', updated_at = now()
       WHERE website_id = $1`,
      [site.id]
    );

    if (jobId) {
      await db.query("UPDATE monitoring_jobs SET status = 'completed', finished_at = now() WHERE id = $1", [jobId]);
    }

    return {
      skipped: false,
      history: hist,
      audit: newAudit,
      resolved: autoResolved,
      newly_detected: newlyDetected
    };
  } catch (err) {
    if (jobId) {
      await db.query("UPDATE monitoring_jobs SET status = 'failed', finished_at = now(), error = $2 WHERE id = $1", [
        jobId,
        err.message
      ]).catch(() => {});
    }
    await db
      .query(
        `INSERT INTO monitoring_history(website_id, user_id, summary, status)
         SELECT id, user_id, $2, 'failed' FROM websites WHERE id = $1`,
        [websiteId, `Monitoring check failed: ${err.message}`]
      )
      .catch(() => {});
    await db
      .query(
        `UPDATE seo_monitoring_settings SET last_run_at = now(), last_status = 'failed', updated_at = now() WHERE website_id = $1`,
        [websiteId]
      )
      .catch(() => {});
    throw err;
  }
}

async function runDueMonitoringJobs({ maxJobs = 10, timeBudgetMs = 0 } = {}) {
  const startedAt = Date.now();
  await recoverStaleJobs();
  const due = await db.query(`
    SELECT s.website_id, s.user_id
    FROM seo_monitoring_settings s
    WHERE s.enabled = true AND (s.next_run_at IS NULL OR s.next_run_at <= now())
    ORDER BY s.next_run_at ASC NULLS FIRST
    LIMIT $1
  `, [Math.max(1, Math.min(Number(maxJobs) || 10, 25))]);

  const results = [];
  for (const row of due.rows) {
    if (timeBudgetMs > 0 && Date.now() - startedAt > timeBudgetMs) {
      break;
    }
    try {
      const r = await runWebsiteMonitoringCheck(row.website_id, { userId: row.user_id, trigger: 'schedule' });
      results.push({ website_id: row.website_id, ok: true, ...r });
    } catch (e) {
      console.warn(`[Monitor Job Error] website=${row.website_id}:`, e.message);
      results.push({ website_id: row.website_id, ok: false, error: e.message });
    }
  }
  return results;
}

function startScheduler(intervalMs = Number(process.env.MONITOR_POLL_MS || 5 * 60 * 1000)) {
  if (
    pollTimer ||
    process.env.NODE_ENV === 'test' ||
    process.env.DISABLE_IN_PROCESS_MONITOR === 'true' ||
    Boolean(process.env.VERCEL)
  ) {
    return null;
  }
  // Recover stale running locks cleanly at boot without blocking startup
  setTimeout(() => {
    runDueMonitoringJobs().catch((e) => console.warn('[Monitor Poll Error]', e.message));
  }, 8000).unref();

  pollTimer = setInterval(() => {
    runDueMonitoringJobs().catch((e) => console.warn('[Monitor Poll Error]', e.message));
  }, intervalMs);
  pollTimer.unref();
  return pollTimer;
}

function stopScheduler() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

module.exports = {
  runWebsiteMonitoringCheck,
  runDueMonitoringJobs,
  recoverStaleJobs,
  startScheduler,
  stopScheduler
};
