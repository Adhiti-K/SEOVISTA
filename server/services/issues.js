const db = require('../config/db');

const PRIORITY_BY_SEVERITY = { critical: 1, high: 2, medium: 3, low: 4 };

function makeIssueKey(source, item) {
  if (item.issue_key) return String(item.issue_key).slice(0, 180);
  const slug = String(item.title || 'issue')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 80);
  const urlPart = item.affected_url ? ':' + String(item.affected_url).slice(0, 80) : '';
  return `${source}:${slug}${urlPart}`;
}

/**
 * Synchronizes issues detected from SEO Audits, Performance Analysis, or Broken Link Checks.
 * - Deduplicates repeated findings per website using `issue_key`
 * - Preserves resolution history in `seo_issue_history`
 * - Automatically marks previously open/in-progress issues as `resolved` when a reliable scan
 *   confirms they are no longer present.
 */
async function syncWebsiteIssues({
  websiteId,
  userId,
  auditId = null,
  source = 'seo',
  detectedIssues = [],
  autoResolveMissing = true,
  actor = 'scan'
}) {
  // Fetch existing issues for this website + source (if DB supports it)
  const existingRes = await db
    .query('SELECT * FROM seo_issues WHERE website_id = $1 AND source = $2 ORDER BY id DESC', [websiteId, source])
    .catch(() => ({ rows: [] }));
  const existingRows = existingRes.rows || [];

  const byKey = new Map();
  for (const row of existingRows) {
    const k = row.issue_key || makeIssueKey(source, row);
    if (!byKey.has(k)) byKey.set(k, row);
  }

  const detectedKeys = new Set();
  const newlyDetected = [];
  const savedIssues = [];

  for (const item of detectedIssues) {
    const key = makeIssueKey(source, item);
    if (detectedKeys.has(key)) continue;
    detectedKeys.add(key);

    const priority = item.priority || PRIORITY_BY_SEVERITY[item.severity] || 3;
    const prev = byKey.get(key);

    if (prev && prev.status !== 'resolved') {
      // Update existing unresolved issue instead of inserting a duplicate
      const upd = (
        await db.query(
          `UPDATE seo_issues
           SET audit_id = COALESCE($1, audit_id),
               description = $2,
               severity = $3,
               priority = $4,
               recommendation = $5,
               affected_url = $6,
               last_seen_at = now()
           WHERE id = $7 RETURNING *`,
          [auditId, item.description, item.severity, priority, item.recommendation, item.affected_url, prev.id]
        )
      ).rows[0];
      savedIssues.push(upd || prev);
    } else if (prev && prev.status === 'resolved') {
      // Regression: previously resolved issue reappeared!
      const reopened = (
        await db.query(
          `UPDATE seo_issues
           SET audit_id = COALESCE($1, audit_id),
               status = 'open',
               resolved_at = NULL,
               description = $2,
               severity = $3,
               priority = $4,
               recommendation = $5,
               affected_url = $6,
               last_seen_at = now()
           WHERE id = $7 RETURNING *`,
          [auditId, item.description, item.severity, priority, item.recommendation, item.affected_url, prev.id]
        )
      ).rows[0];
      if (reopened) {
        savedIssues.push(reopened);
        newlyDetected.push(reopened.title);
        await db
          .query(
            `INSERT INTO seo_issue_history(issue_id, website_id, user_id, old_status, new_status, changed_by, note)
             VALUES($1, $2, $3, 'resolved', 'open', $4, 'Issue re-detected during scan')`,
            [reopened.id, websiteId, userId, actor]
          )
          .catch(() => {});
      }
    } else {
      const inserted = (
        await db.query(
          `INSERT INTO seo_issues(
             audit_id, website_id, title, description, category, severity,
             affected_url, recommendation, status, source, priority, issue_key, last_seen_at
           ) VALUES($1,$2,$3,$4,$5,$6,$7,$8,'open',$9,$10,$11,now()) RETURNING *`,
          [
            auditId,
            websiteId,
            item.title,
            item.description,
            item.category || (source === 'broken_links' ? 'links' : source === 'performance' ? 'technical' : 'technical'),
            item.severity || 'medium',
            item.affected_url || null,
            item.recommendation || '',
            source,
            priority,
            key
          ]
        )
      ).rows[0];
      if (inserted) {
        savedIssues.push(inserted);
        newlyDetected.push(inserted.title);
        await db
          .query(
            `INSERT INTO seo_issue_history(issue_id, website_id, user_id, old_status, new_status, changed_by, note)
             VALUES($1, $2, $3, NULL, 'open', $4, $5)`,
            [inserted.id, websiteId, userId, actor, `Detected via ${source} scan`]
          )
          .catch(() => {});
      }
    }
  }

  const autoResolved = [];
  if (autoResolveMissing) {
    for (const row of existingRows) {
      if (row.status === 'resolved') continue;
      const k = row.issue_key || makeIssueKey(source, row);
      if (!detectedKeys.has(k)) {
        await db.query(
          `UPDATE seo_issues SET status = 'resolved', resolved_at = now() WHERE id = $1`,
          [row.id]
        );
        await db
          .query(
            `INSERT INTO seo_issue_history(issue_id, website_id, user_id, old_status, new_status, changed_by, note)
             VALUES($1, $2, $3, $4, 'resolved', $5, $6)`,
            [row.id, websiteId, userId, row.status, actor, `Confirmed resolved by latest ${source} scan`]
          )
          .catch(() => {});
        autoResolved.push(row.title);
      }
    }
  }

  return { savedIssues, newlyDetected, autoResolved };
}

module.exports = { syncWebsiteIssues, makeIssueKey, PRIORITY_BY_SEVERITY };
