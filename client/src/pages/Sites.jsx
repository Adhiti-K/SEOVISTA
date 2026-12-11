import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Globe,
  Plus,
  Play,
  ExternalLink,
  Edit3,
  Trash2,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Search,
  Clock,
  ArrowUpRight,
  ArrowDownRight,
  History,
  ShieldCheck,
  Eye,
  LayoutGrid,
  List,
  FileText,
  BookOpen,
  Image as ImageIcon,
  Users,
  Unlink
} from 'lucide-react';
import api, { call } from '../services/api.js';
import {
  ScoreRing,
  StatusBadge,
  Favicon,
  ProgressBar,
  CopyButton,
  Modal,
  ConfirmDialog,
  PageSkeleton,
  EmptyState,
  SeverityIcon,
  getScoreColor
} from '../components/ui.jsx';

const WHY_IT_MATTERS = {
  metadata: 'Search engines use titles and meta descriptions to understand page relevance and form the clickable snippet users see in Google search results.',
  headings: 'A clear single H1 and structured H2 hierarchy help both visitors and search crawlers grasp the primary topic of your page quickly.',
  images: 'Descriptive alt attributes allow search engines to index your images and make your site accessible to screen-reader users.',
  technical: 'Core technical signals like HTTPS, viewport configuration, canonicals, and crawl directives directly protect trust, indexing, and mobile usability.',
  links: 'Clean internal and external links distribute authority across your site and prevent dead ends for crawlers and visitors.',
  content: 'Thorough, helpful page copy gives search engines enough context to match your page with real user search intent.'
};

function isValidHttpUrl(val) {
  try {
    const u = new URL((val || '').trim());
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

export function useSites() {
  const [sites, setSites] = useState([]);
  const [sid, setSid] = useState('');
  const [loaded, setLoaded] = useState(false);

  const load = () =>
    call(api.get('/websites'))
      .then((w) => {
        setSites(w);
        setSid((s) => s || (w[0]?.id ?? ''));
        setLoaded(true);
      })
      .catch((e) => {
        toast.error(e.message);
        setLoaded(true);
      });

  useEffect(() => {
    load();
  }, []);

  return { sites, sid, setSid, loaded, reload: load };
}

export const SiteSelect = ({ sites, sid, setSid }) =>
  sites.length ? (
    <select value={sid} onChange={(e) => setSid(e.target.value)} style={{ minWidth: 260 }}>
      {sites.map((s) => (
        <option key={s.id} value={s.id}>
          {s.name} ({s.url})
        </option>
      ))}
    </select>
  ) : (
    <div style={{ color: 'var(--text-muted)', fontSize: '0.86rem' }}>
      No websites yet. Add one under My Websites.
    </div>
  );

export function Websites() {
  const navigate = useNavigate();
  const { sites, loaded, reload } = useSites();
  const [audits, setAudits] = useState([]);
  const [search, setSearch] = useState('');
  const [view, setView] = useState('cards'); // 'cards' | 'table'
  const [busyId, setBusyId] = useState(0);

  // Add / Edit / Delete modals
  const [addOpen, setAddOpen] = useState(false);
  const [editSite, setEditSite] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [form, setForm] = useState({ name: '', url: '' });
  const [formErr, setFormErr] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadAudits = () => {
    call(api.get('/audits'))
      .then(setAudits)
      .catch(() => {});
  };

  useEffect(() => {
    loadAudits();
  }, []);

  const latestAuditBySite = {};
  for (const a of audits) {
    if (!latestAuditBySite[a.website_id]) latestAuditBySite[a.website_id] = a;
  }

  const openAddModal = () => {
    setForm({ name: '', url: '' });
    setFormErr('');
    setAddOpen(true);
  };

  const openEditModal = (site) => {
    setForm({ name: site.name, url: site.url });
    setFormErr('');
    setEditSite(site);
  };

  const handleAdd = async (e) => {
    e.preventDefault();
    const name = form.name.trim();
    const url = form.url.trim();
    if (!name) return setFormErr('Please enter a website name.');
    if (!isValidHttpUrl(url)) return setFormErr('Enter a valid URL starting with https:// or http://');

    setSubmitting(true);
    setFormErr('');
    try {
      await call(api.post('/websites', { name, url }));
      toast.success('Website added successfully');
      setAddOpen(false);
      reload();
    } catch (x) {
      setFormErr(x.message);
    }
    setSubmitting(false);
  };

  const handleEdit = async (e) => {
    e.preventDefault();
    const name = form.name.trim();
    const url = form.url.trim();
    if (!name) return setFormErr('Website name cannot be empty.');
    if (!isValidHttpUrl(url)) return setFormErr('Enter a valid URL starting with https:// or http://');

    setSubmitting(true);
    setFormErr('');
    try {
      await call(api.patch('/websites/' + editSite.id, { name, url }));
      toast.success('Website updated');
      setEditSite(null);
      reload();
      loadAudits();
    } catch (x) {
      setFormErr(x.message);
    }
    setSubmitting(false);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSubmitting(true);
    try {
      await call(api.delete('/websites/' + deleteTarget.id));
      toast.success('Website deleted');
      setDeleteTarget(null);
      reload();
    } catch (x) {
      toast.error(x.message);
    }
    setSubmitting(false);
  };

  const runAudit = async (id) => {
    setBusyId(id);
    try {
      const d = await call(api.post(`/websites/${id}/audit`));
      toast.success(`Audit complete: ${d.audit.overall_score}/100`);
      reload();
      loadAudits();
    } catch (x) {
      toast.error(x.message);
    }
    setBusyId(0);
  };

  if (!loaded) return <PageSkeleton cards={3} />;

  const filtered = sites.filter(
    (s) =>
      s.name.toLowerCase().includes(search.toLowerCase()) ||
      s.url.toLowerCase().includes(search.toLowerCase())
  );

  const auditedSites = sites.filter((s) => s.latest_score != null);
  const avgPortfolioScore = auditedSites.length
    ? Math.round(auditedSites.reduce((acc, s) => acc + s.latest_score, 0) / auditedSites.length)
    : null;
  const pendingSites = sites.length - auditedSites.length;

  return (
    <>
      {/* Portfolio KPI Summary */}
      <div className="kpi-grid">
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Tracked Websites</span>
            <div className="stat-icon" style={{ background: 'var(--blue-soft)', color: 'var(--blue)' }}>
              <Globe size={17} />
            </div>
          </div>
          <div className="stat-value">{sites.length}</div>
          <div className="stat-foot">Active web properties</div>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Portfolio Avg Score</span>
            <div className="stat-icon" style={{ background: 'var(--cyan-soft)', color: 'var(--cyan)' }}>
              <ShieldCheck size={17} />
            </div>
          </div>
          <div className="stat-value">
            {avgPortfolioScore != null ? avgPortfolioScore : '–'}
            {avgPortfolioScore != null && <span style={{ fontSize: '0.95rem', color: 'var(--text-muted)' }}>/100</span>}
          </div>
          <div className="stat-foot">Across audited domains</div>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Audited Properties</span>
            <div className="stat-icon" style={{ background: 'var(--success-bg)', color: 'var(--success-text)' }}>
              <CheckCircle2 size={17} />
            </div>
          </div>
          <div className="stat-value" style={{ color: 'var(--success-text)' }}>{auditedSites.length}</div>
          <div className="stat-foot">With stored SEO baseline</div>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Pending Audit</span>
            <div className="stat-icon" style={{ background: 'var(--warning-bg)', color: 'var(--warning-text)' }}>
              <Clock size={17} />
            </div>
          </div>
          <div className="stat-value" style={{ color: pendingSites > 0 ? 'var(--warning-text)' : 'var(--text-strong)' }}>
            {pendingSites}
          </div>
          <div className="stat-foot">Awaiting initial scan</div>
        </div>
      </div>

      {/* Toolbar */}
      <div className="card" style={{ padding: '16px 20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', flex: '1 1 260px', maxWidth: 380 }}>
            <Search size={15} className="topbar-search-icon" />
            <input
              placeholder="Filter websites by name or URL…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ width: '100%', paddingLeft: 34 }}
            />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="tabs-bar" style={{ marginBottom: 0 }}>
              <button
                type="button"
                className={`tab-btn ${view === 'cards' ? 'active' : ''}`}
                style={{ padding: '5px 10px' }}
                onClick={() => setView('cards')}
                title="Grid view"
              >
                <LayoutGrid size={14} />
              </button>
              <button
                type="button"
                className={`tab-btn ${view === 'table' ? 'active' : ''}`}
                style={{ padding: '5px 10px' }}
                onClick={() => setView('table')}
                title="Table view"
              >
                <List size={14} />
              </button>
            </div>
            <button onClick={openAddModal}>
              <Plus size={16} />
              <span>Add Website</span>
            </button>
          </div>
        </div>
      </div>

      {/* Websites Grid / Table */}
      {!sites.length ? (
        <div className="card">
          <EmptyState
            icon={Globe}
            title="No websites tracked yet"
            description="Add your website URL to run comprehensive technical SEO audits, monitor issues, and discover Google search competitors."
            action={
              <button onClick={openAddModal}>
                <Plus size={16} />
                <span>Add Your First Website</span>
              </button>
            }
          />
        </div>
      ) : !filtered.length ? (
        <div className="card">
          <EmptyState
            icon={Search}
            title="No matching websites"
            description={`No properties matched "${search}".`}
          />
        </div>
      ) : view === 'table' ? (
        <div className="card">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Website</th>
                  <th>URL</th>
                  <th>SEO Score</th>
                  <th>Change</th>
                  <th>Last Audit</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {filtered.map((site) => {
                  const latest = latestAuditBySite[site.id];
                  const diff =
                    site.previous_score != null && site.latest_score != null
                      ? site.latest_score - site.previous_score
                      : null;
                  return (
                    <tr key={site.id}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <Favicon url={site.url} size={18} />
                          <b>{site.name}</b>
                        </div>
                      </td>
                      <td>
                        <a href={site.url} target="_blank" rel="noreferrer" style={{ fontSize: '0.82rem' }}>
                          {site.url}
                        </a>
                      </td>
                      <td>
                        <span className={`badge ${site.latest_score == null ? 'badge-neutral' : site.latest_score >= 80 ? 'badge-success' : site.latest_score >= 50 ? 'badge-warning' : 'badge-danger'}`}>
                          {site.latest_score != null ? `${site.latest_score}/100` : 'Pending'}
                        </span>
                      </td>
                      <td className="tabular-nums">
                        {diff != null ? (
                          <span style={{ fontWeight: 700, color: diff >= 0 ? 'var(--success-text)' : 'var(--danger-text)' }}>
                            {diff >= 0 ? `+${diff}` : diff}
                          </span>
                        ) : '–'}
                      </td>
                      <td className="tabular-nums">{latest ? new Date(latest.created_at).toLocaleDateString() : 'Never'}</td>
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: 6 }}>
                          <button className="btn-sm" disabled={busyId === site.id} onClick={() => runAudit(site.id)}>
                            <Play size={12} /> {busyId === site.id ? 'Auditing…' : 'Audit'}
                          </button>
                          <button className="btn-secondary btn-sm" onClick={() => navigate(`/audit?site=${site.id}`)}>
                            Details
                          </button>
                          <button type="button" className="icon-btn" onClick={() => openEditModal(site)}><Edit3 size={14} /></button>
                          <button type="button" className="icon-btn" style={{ color: 'var(--danger-text)' }} onClick={() => setDeleteTarget(site)}><Trash2 size={14} /></button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid-auto">
          {filtered.map((site) => {
            const latest = latestAuditBySite[site.id];
            const diff =
              site.previous_score != null && site.latest_score != null
                ? site.latest_score - site.previous_score
                : null;
            const isAudited = site.latest_score != null;
            const isNotAuditable = !isAudited && !!latest;

            return (
              <div
                key={site.id}
                className="card"
                style={{
                  marginBottom: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 15,
                  borderTop: `3px solid ${getScoreColor(site.latest_score)}`
                }}
              >
                {/* Card Header */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 11, minWidth: 0 }}>
                    <Favicon url={site.url} size={20} />
                    <div style={{ minWidth: 0 }}>
                      <h4 style={{ fontSize: '0.98rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {site.name}
                      </h4>
                      <a
                        href={site.url}
                        target="_blank"
                        rel="noreferrer"
                        style={{
                          fontSize: '0.78rem',
                          color: 'var(--text-muted)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          maxWidth: '100%',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        <span>{site.url.replace(/^https?:\/\//, '')}</span>
                        <ExternalLink size={11} />
                      </a>
                    </div>
                  </div>
                  <ScoreRing score={site.latest_score} size={58} stroke={5} label="" />
                </div>

                {/* Metadata row */}
                <div
                  className="card-subtle"
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: 10,
                    padding: '10px 12px'
                  }}
                >
                  <div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }}>Audit Status</div>
                    <div style={{ marginTop: 3, display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span className={`badge ${isAudited ? 'badge-success' : isNotAuditable ? 'badge-warning' : 'badge-neutral'}`}>
                        {isAudited ? 'Audited' : isNotAuditable ? (latest.audit_status || 'Not Auditable') : 'Pending'}
                      </span>
                      {diff != null && (
                        <span
                          className="tabular-nums"
                          style={{
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            color: diff >= 0 ? 'var(--success-text)' : 'var(--danger-text)',
                            display: 'inline-flex',
                            alignItems: 'center'
                          }}
                        >
                          {diff >= 0 ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
                          {diff >= 0 ? `+${diff}` : diff}
                        </span>
                      )}
                    </div>
                  </div>

                  <div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }}>Last Audited</div>
                    <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-strong)', marginTop: 3, display: 'flex', alignItems: 'center', gap: 4 }}>
                      <Clock size={12} color="var(--text-muted)" />
                      <span>{latest ? new Date(latest.created_at).toLocaleDateString() : 'Never'}</span>
                    </div>
                  </div>
                </div>

                {/* Quick Module Jumps */}
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button type="button" className="chat-nav-chip" onClick={() => navigate('/competitors')}>
                    <Users size={11} /> Competitors
                  </button>
                  <button type="button" className="chat-nav-chip" onClick={() => navigate('/links')}>
                    <Unlink size={11} /> Broken Links
                  </button>
                </div>

                {/* Actions */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 'auto', paddingTop: 6, borderTop: '1px solid var(--border)' }}>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      className="btn-sm"
                      disabled={busyId === site.id}
                      onClick={() => runAudit(site.id)}
                    >
                      <Play size={13} />
                      <span>{busyId === site.id ? 'Auditing…' : 'Run Audit'}</span>
                    </button>
                    <button
                      className="btn-secondary btn-sm"
                      onClick={() => navigate(`/audit?site=${site.id}`)}
                    >
                      <Eye size={13} />
                      <span>View Details</span>
                    </button>
                  </div>

                  <div style={{ display: 'flex', gap: 4 }}>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => openEditModal(site)}
                      title="Edit website"
                    >
                      <Edit3 size={14} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => setDeleteTarget(site)}
                      title="Delete website"
                      style={{ color: 'var(--danger-text)' }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add Website Modal */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add New Website"
        subtitle="Register a domain to monitor SEO health, broken links, and search competitors."
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setAddOpen(false)}>
              Cancel
            </button>
            <button type="submit" form="add-site-form" disabled={submitting}>
              {submitting ? 'Adding…' : 'Add Website'}
            </button>
          </>
        }
      >
        <form id="add-site-form" onSubmit={handleAdd} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label className="form-label">Website Name</label>
            <input
              required
              placeholder="e.g. Acme Coffee Roasters"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              style={{ width: '100%' }}
            />
          </div>
          <div>
            <label className="form-label">Website URL</label>
            <input
              required
              placeholder="https://example.com"
              value={form.url}
              onChange={(e) => setForm({ ...form, url: e.target.value })}
              style={{ width: '100%' }}
            />
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginTop: 4 }}>
              Include the full protocol (`https://` or `http://`).
            </span>
          </div>
          {formErr && <div className="form-error">{formErr}</div>}
        </form>
      </Modal>

      {/* Edit Website Modal */}
      <Modal
        open={!!editSite}
        onClose={() => setEditSite(null)}
        title="Edit Website"
        subtitle="Update the display name or canonical target URL."
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setEditSite(null)}>
              Cancel
            </button>
            <button type="submit" form="edit-site-form" disabled={submitting}>
              {submitting ? 'Saving…' : 'Save Changes'}
            </button>
          </>
        }
      >
        <form id="edit-site-form" onSubmit={handleEdit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label className="form-label">Website Name</label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              style={{ width: '100%' }}
            />
          </div>
          <div>
            <label className="form-label">Website URL</label>
            <input
              required
              value={form.url}
              onChange={(e) => setForm({ ...form, url: e.target.value })}
              style={{ width: '100%' }}
            />
          </div>
          {formErr && <div className="form-error">{formErr}</div>}
        </form>
      </Modal>

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        busy={submitting}
        title="Delete Website"
        confirmText="Delete Website"
        message={`Are you sure you want to delete "${deleteTarget?.name}"? This permanently removes all audit history, detected issues, keywords, and tracked competitors for this property.`}
      />
    </>
  );
}

export function AuditView({ data, website, onReAudit, auditing }) {
  const a = data.audit;
  const [opt, setOpt] = useState(a.ai_improvements || null);
  const [optimizing, setOptimizing] = useState(false);
  const [history, setHistory] = useState([]);
  const [showHistory, setShowHistory] = useState(false);
  const [sevFilter, setSevFilter] = useState('all');
  const [psi, setPsi] = useState((data.performance_metrics || a.performance_metrics)?.pagespeed || null);
  const [psiLoading, setPsiLoading] = useState(false);

  useEffect(() => {
    setOpt(a.ai_improvements || null);
    setPsi((data.performance_metrics || a.performance_metrics)?.pagespeed || null);
    if (a.website_id) {
      call(api.get(`/websites/${a.website_id}/optimization-history`))
        .then(setHistory)
        .catch(() => {});
    }
  }, [a.id]);

  const runOptimizer = async () => {
    setOptimizing(true);
    try {
      const res = await call(api.post(`/audits/${a.id}/optimize`));
      setOpt(res.improvements);
      toast.success('AI Content Improvements generated!');
      if (a.website_id) {
        const h = await call(api.get(`/websites/${a.website_id}/optimization-history`));
        setHistory(h);
      }
    } catch (e) {
      toast.error(e.message);
    }
    setOptimizing(false);
  };

  const cats = a.category_scores || {};
  // Group logical SaaS category cards cleanly from actual category_scores
  const onPageVals = [cats.metadata, cats.headings].filter((v) => v != null);
  const onPageScore = onPageVals.length
    ? Math.round(onPageVals.reduce((x, y) => x + y, 0) / onPageVals.length)
    : null;

  const categoryCards = [
    { label: 'Technical SEO', key: 'technical', score: cats.technical, icon: ShieldCheck, hint: 'HTTPS, viewport, canonical, crawlability' },
    { label: 'On-Page SEO', key: 'onpage', score: onPageScore, icon: FileText, hint: 'Page titles, meta descriptions & headings' },
    { label: 'Content SEO', key: 'content', score: cats.content, icon: BookOpen, hint: 'Word count & topical completeness' },
    { label: 'Image Optimization', key: 'images', score: cats.images, icon: ImageIcon, hint: 'Alt attributes & visual accessibility' }
  ];

  const checksArr = Array.isArray(a.results) ? a.results : [];
  const passedChecks = checksArr.filter((c) => c.status === 'pass').length;
  const warnChecks = checksArr.filter((c) => c.status === 'warn').length;
  const failChecks = checksArr.filter((c) => c.status === 'fail').length;
  const notTestedChecks = checksArr.filter((c) => c.status === 'na').length;
  const pageContext = data.page_context || a.page_context || {};
  const crawlLimitations = data.crawl_limitations || a.crawl_limitations || pageContext.crawl_limitations || [];
  const perf = data.performance_metrics || a.performance_metrics || null;
  const auditStatus = data.audit_status || a.audit_status || a.scoring_breakdown?.audit_status || 'COMPLETE AUDIT';
  const coveragePct = data.coverage_pct ?? a.coverage_pct ?? a.scoring_breakdown?.coverage_pct ?? null;

  const runPageSpeedTest = async () => {
    if (!a.website_id) return;
    setPsiLoading(true);
    try {
      const r = await call(api.post(`/websites/${a.website_id}/pagespeed`));
      setPsi(r);
      if (r.available) toast.success('Google PageSpeed Insights telemetry loaded');
      else toast(r.reason || 'PageSpeed Insights unavailable', { icon: 'ℹ️' });
    } catch (e) {
      toast.error(e.message);
    }
    setPsiLoading(false);
  };

  const issues = data.issues || [];
  const sevCounts = {
    all: issues.length,
    critical: issues.filter((i) => i.severity === 'critical').length,
    high: issues.filter((i) => i.severity === 'high').length,
    medium: issues.filter((i) => i.severity === 'medium').length,
    low: issues.filter((i) => i.severity === 'low').length
  };
  const visibleIssues = sevFilter === 'all' ? issues : issues.filter((i) => i.severity === sevFilter);

  const healthLabel =
    a.overall_score == null
      ? { text: 'Not Auditable (Insufficient Crawl Data)', cls: 'badge-neutral' }
      : auditStatus === 'PARTIAL AUDIT'
      ? { text: 'Partial Audit Score', cls: 'badge-warning' }
      : a.overall_score >= 80
      ? { text: 'Strong Technical Health', cls: 'badge-success' }
      : a.overall_score >= 50
      ? { text: 'Needs Optimization', cls: 'badge-warning' }
      : { text: 'Critical Fixes Needed', cls: 'badge-danger' };

  return (
    <>
      {/* Hero Score & Category Cards */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 22, flexWrap: 'wrap' }}>
            <ScoreRing score={a.overall_score} size={124} stroke={10} label={a.overall_score == null ? 'Not Auditable' : auditStatus === 'PARTIAL AUDIT' ? 'Partial Score' : 'SEO Score'} />
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <h2 style={{ fontSize: '1.35rem' }}>{website?.name || 'Website Audit'}</h2>
                <StatusBadge value={auditStatus} />
                <span className={`badge ${healthLabel.cls}`}>{healthLabel.text}</span>
                {coveragePct != null && (
                  <span className="badge badge-cyan">{coveragePct}% Coverage</span>
                )}
                {data.score_change != null && (
                  <span
                    className={`badge ${data.score_change >= 0 ? 'badge-success' : 'badge-danger'}`}
                  >
                    {data.score_change >= 0 ? `+${data.score_change}` : data.score_change} vs prior
                  </span>
                )}
              </div>
              {website?.url && (
                <a
                  href={website.url}
                  target="_blank"
                  rel="noreferrer"
                  style={{ fontSize: '0.84rem', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 5, marginTop: 4 }}
                >
                  <span>{website.url}</span>
                  <ExternalLink size={12} />
                </a>
              )}
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 8, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Clock size={13} /> Audited {new Date(a.created_at).toLocaleString()}
                </span>
                {checksArr.length > 0 && (
                  <>
                    <span className="badge badge-success">{passedChecks} Passed</span>
                    <span className="badge badge-warning">{warnChecks} Warnings</span>
                    <span className="badge badge-danger">{failChecks} Failed</span>
                    {notTestedChecks > 0 && (
                      <span className="badge badge-neutral">{notTestedChecks} Not Tested</span>
                    )}
                  </>
                )}
              </div>
              {perf && (
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 6 }}>
                  Server Telemetry: HTTP {perf.http_status ?? 'Skipped'} · TTFB {perf.response_time_ms ?? '–'}ms · HTML {perf.html_size_kb ?? '–'}KB · Encoding: {perf.content_encoding || 'unspecified'} (HTTP/HTML only, not Core Web Vitals)
                </div>
              )}
              {crawlLimitations.length > 0 && (
                <div style={{ marginTop: 10, padding: '8px 12px', borderRadius: 'var(--radius-xs)', background: 'var(--warning-bg)', border: '1px solid var(--warning-border)', fontSize: '0.8rem', color: 'var(--warning-text)' }}>
                  <b>Crawl Notice:</b> {crawlLimitations.join(' ')}
                </div>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {onReAudit && (
              <button className="btn-secondary" disabled={auditing} onClick={onReAudit}>
                <Play size={14} />
                <span>{auditing ? 'Auditing…' : 'Run New Audit'}</span>
              </button>
            )}
            {a.website_id && (
              <button type="button" className="btn-secondary" disabled={psiLoading} onClick={runPageSpeedTest}>
                <ShieldCheck size={14} />
                <span>{psiLoading ? 'Running PageSpeed…' : 'PageSpeed Insights'}</span>
              </button>
            )}
            <button disabled={optimizing} onClick={runOptimizer}>
              <Sparkles size={15} />
              <span>{optimizing ? 'Generating AI Fixes…' : opt ? 'Regenerate AI Content' : 'AI Content Studio'}</span>
            </button>
          </div>
        </div>

        {psi && (
          <div style={{ marginTop: 16, padding: '12px 14px', borderRadius: 'var(--radius-sm)', background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
            {!psi.available ? (
              <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                <b>Google PageSpeed Insights:</b> {psi.reason}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: '0.82rem' }}>
                <div>
                  <b>Google PageSpeed Insights (Lighthouse Lab · Mobile):</b> Perf <b>{psi.mobile?.lighthouse_lab?.performance_score ?? '–'}</b> · A11y <b>{psi.mobile?.lighthouse_lab?.accessibility_score ?? '–'}</b> · Best Practices <b>{psi.mobile?.lighthouse_lab?.best_practices_score ?? '–'}</b> · SEO <b>{psi.mobile?.lighthouse_lab?.seo_score ?? '–'}</b> · LCP <b>{psi.mobile?.lighthouse_lab?.lcp_ms ?? '–'}ms</b> · CLS <b>{psi.mobile?.lighthouse_lab?.cls ?? '–'}</b>
                </div>
                <div style={{ color: 'var(--text-muted)' }}>
                  <b>CrUX Real-User Field Data:</b>{' '}
                  {psi.mobile?.crux_field_data?.available === false
                    ? psi.mobile.crux_field_data.note
                    : `Category ${psi.mobile?.crux_field_data?.overall_category || '–'} · LCP p75 ${psi.mobile?.crux_field_data?.lcp_ms_p75 ?? '–'}ms · INP p75 ${psi.mobile?.crux_field_data?.inp_ms_p75 ?? '–'}ms · CLS p75 ${psi.mobile?.crux_field_data?.cls_p75 ?? '–'}`}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Category Score Cards */}
        <div className="kpi-grid" style={{ marginTop: 22, marginBottom: 0 }}>
          {categoryCards.map((c) => {
            const CIcon = c.icon;
            return (
              <div
                key={c.key}
                className="card-subtle"
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-strong)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <CIcon size={14} color="var(--cyan)" />
                    {c.label}
                  </span>
                  <span className="tabular-nums" style={{ fontSize: '0.95rem', fontWeight: 800, color: 'var(--cyan)' }}>
                    {c.score != null ? `${c.score}/100` : 'N/A'}
                  </span>
                </div>
                <ProgressBar value={c.score ?? 0} />
                <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)', marginTop: 7 }}>{c.hint}</div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Organized SEO Issues Section */}
      <div className="card">
        <div className="card-header">
          <div>
            <div className="card-title">
              <AlertTriangle size={17} color="var(--warning)" />
              <span>Detected SEO Issues ({issues.length})</span>
            </div>
            <div className="card-subtitle">
              Beginner-friendly breakdown of detected problems, why they matter, and how to fix them.
            </div>
          </div>

          <div className="tabs-bar" style={{ marginBottom: 0 }}>
            {['all', 'critical', 'high', 'medium', 'low'].map((s) => (
              <button
                key={s}
                type="button"
                className={`tab-btn ${sevFilter === s ? 'active' : ''}`}
                onClick={() => setSevFilter(s)}
              >
                {s.charAt(0).toUpperCase() + s.slice(1)} ({sevCounts[s]})
              </button>
            ))}
          </div>
        </div>

        {!visibleIssues.length ? (
          <EmptyState
            icon={CheckCircle2}
            title={issues.length === 0 ? 'No issues detected!' : `No ${sevFilter} severity issues`}
            description="Great job keeping this category clean."
          />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {visibleIssues.map((i, idx) => {
              const sevColor =
                i.severity === 'critical'
                  ? 'var(--danger)'
                  : i.severity === 'high'
                  ? 'var(--warning)'
                  : i.severity === 'medium'
                  ? 'var(--info)'
                  : 'var(--text-subtle)';
              return (
                <div
                  key={i.id || idx}
                  style={{
                    border: '1px solid var(--border)',
                    borderLeft: `3px solid ${sevColor}`,
                    borderRadius: 'var(--radius-sm)',
                    padding: '15px 18px',
                    background: 'var(--surface-2)'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <SeverityIcon severity={i.severity} />
                      <b style={{ fontSize: '0.94rem', color: 'var(--text-strong)' }}>{i.title}</b>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span className="badge badge-neutral">{i.category}</span>
                      <StatusBadge value={i.severity} />
                      <StatusBadge value={i.status || 'open'} />
                    </div>
                  </div>

                  <div className="grid-3" style={{ marginTop: 12, marginBottom: 0, gap: 12 }}>
                    <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', padding: '10px 12px', borderRadius: 'var(--radius-xs)' }}>
                      <div style={{ fontSize: '0.71rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                        What We Found
                      </div>
                      <p style={{ fontSize: '0.83rem', marginTop: 4 }}>{i.description}</p>
                    </div>
                    <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', padding: '10px 12px', borderRadius: 'var(--radius-xs)' }}>
                      <div style={{ fontSize: '0.71rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                        Why It Matters
                      </div>
                      <p style={{ fontSize: '0.83rem', marginTop: 4 }}>
                        {WHY_IT_MATTERS[i.category] || 'Improves search crawlability and user engagement.'}
                      </p>
                    </div>
                    <div style={{ background: 'var(--primary-soft)', border: '1px solid var(--primary-border)', padding: '10px 12px', borderRadius: 'var(--radius-xs)' }}>
                      <div style={{ fontSize: '0.71rem', fontWeight: 700, color: 'var(--cyan)', textTransform: 'uppercase' }}>
                        Recommended Solution
                      </div>
                      <p style={{ fontSize: '0.83rem', color: 'var(--text-strong)', marginTop: 4, fontWeight: 500 }}>
                        {i.recommendation}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Measured Technical Checks Table */}
      {Array.isArray(a.results) && a.results.length > 0 && (
        <div className="card">
          <div className="card-header">
            <div className="card-title">
              <ShieldCheck size={17} color="var(--primary)" />
              <span>Measured Technical Checks ({a.results.length})</span>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Check</th>
                  <th>Category</th>
                  <th>Status</th>
                  <th>Observation</th>
                </tr>
              </thead>
              <tbody>
                {a.results.map((c, idx) => (
                  <tr key={idx}>
                    <td><b style={{ textTransform: 'uppercase', fontSize: '0.8rem' }}>{c.id}</b></td>
                    <td><span className="badge badge-neutral">{c.category}</span></td>
                    <td><StatusBadge value={c.status} /></td>
                    <td>{c.detail || 'Verified'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* AI-POWERED SEO CONTENT STUDIO */}
      {opt && (
        <div className="card" style={{ borderColor: 'var(--primary-border)' }}>
          <div className="card-header">
            <div>
              <div className="card-title" style={{ color: 'var(--primary)' }}>
                <Sparkles size={18} />
                <span>AI-Powered SEO Content Studio</span>
              </div>
              <div className="card-subtitle">
                Concrete replacement copy generated by Google Gemini directly from your actual page content.
              </div>
            </div>
            <span className="badge badge-primary">Gemini AI Grounded</span>
          </div>

          {opt.before_after_summary && (
            <div className="grid-2" style={{ marginBottom: 18 }}>
              <div style={{ background: 'var(--danger-bg)', border: '1px solid var(--danger-border)', padding: 14, borderRadius: 'var(--radius-sm)' }}>
                <b style={{ color: 'var(--danger-text)', fontSize: '0.85rem' }}>Current Weaknesses (Before)</b>
                <ul style={{ margin: '8px 0 0', paddingLeft: 18, fontSize: '0.84rem', display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {opt.before_after_summary.current_weaknesses?.map((w, i) => <li key={i}>{w}</li>)}
                </ul>
              </div>
              <div style={{ background: 'var(--success-bg)', border: '1px solid var(--success-border)', padding: 14, borderRadius: 'var(--radius-sm)' }}>
                <b style={{ color: 'var(--success-text)', fontSize: '0.85rem' }}>What AI Improvements Solve (After)</b>
                <ul style={{ margin: '8px 0 0', paddingLeft: 18, fontSize: '0.84rem', display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {opt.before_after_summary.improved_strengths?.map((s, i) => <li key={i}>{s}</li>)}
                </ul>
              </div>
            </div>
          )}

          {/* 1. AI SEO Title Generator */}
          <div className="studio-block">
            <h4 style={{ fontSize: '0.95rem', marginBottom: 4 }}>1. AI SEO Title Generator</h4>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: 10 }}>
              <b>Current Title:</b> "{pageContext.title || 'None'}" ({pageContext.title?.length || 0} characters)
            </div>
            {opt.titles?.map((t, idx) => (
              <div key={idx} className={`studio-option ${t.is_recommended ? 'recommended' : ''}`}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <b style={{ fontSize: '0.92rem' }}>{t.title}</b>
                    {t.is_recommended && <span className="badge badge-success">Recommended</span>}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span className="tabular-nums" style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>{t.char_count} chars</span>
                    <CopyButton text={t.title} label="Copy Title" toastLabel="Title" />
                  </div>
                </div>
                <p style={{ fontSize: '0.81rem', color: 'var(--text-muted)', marginTop: 6 }}>
                  <b>Why it works:</b> {t.why_better}
                </p>
              </div>
            ))}
          </div>

          {/* 2. AI Meta Description Generator */}
          <div className="studio-block">
            <h4 style={{ fontSize: '0.95rem', marginBottom: 4 }}>2. AI Meta Description Generator</h4>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: 10 }}>
              <b>Current Description:</b> "{pageContext.description || 'None'}" ({pageContext.description?.length || 0} characters)
            </div>
            {opt.descriptions?.map((d, idx) => (
              <div key={idx} className="studio-option">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
                  <p style={{ fontSize: '0.88rem', flex: 1 }}>"{d.description}"</p>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span className="tabular-nums" style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>{d.char_count} chars</span>
                    <CopyButton text={d.description} label="Copy" toastLabel="Meta Description" />
                  </div>
                </div>
                <div style={{ fontSize: '0.79rem', color: 'var(--text-muted)', marginTop: 6 }}>
                  <b>Keywords:</b> {d.keywords_used?.join(', ')} · <b>Why it works:</b> {d.why_better}
                </div>
              </div>
            ))}
          </div>

          {/* 3. Heading Structure */}
          {opt.headings && (
            <div className="studio-block">
              <h4 style={{ fontSize: '0.95rem', marginBottom: 10 }}>3. Heading Structure & H1/H2 Optimizer</h4>
              <div style={{ background: 'var(--bg)', padding: 12, borderRadius: 'var(--radius-sm)', border: '1px solid var(--border)', marginBottom: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <div>
                    <span className="badge badge-primary" style={{ marginBottom: 4 }}>Optimized H1</span>
                    <div style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-strong)' }}>{opt.headings.suggested_h1}</div>
                  </div>
                  <CopyButton text={opt.headings.suggested_h1} label="Copy H1" toastLabel="H1 Heading" />
                </div>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: 6 }}>{opt.headings.h1_rationale}</p>
              </div>

              <div className="grid-2" style={{ marginBottom: 0, gap: 10 }}>
                {opt.headings.suggested_h2s?.map((h, i) => (
                  <div key={i} className="studio-option" style={{ marginTop: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <b style={{ fontSize: '0.86rem' }}>H2: {h.heading}</b>
                      <CopyButton text={h.heading} label="Copy" toastLabel="H2 Heading" />
                    </div>
                    <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 4 }}>{h.purpose}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 4. AI Content Expansion */}
          {opt.content_expansion && (
            <div className="studio-block">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <h4 style={{ fontSize: '0.95rem' }}>4. Content Expansion (Thin Content Fix)</h4>
                <CopyButton text={opt.content_expansion.improved_copy} label="Copy Section" toastLabel="Expanded Copy" />
              </div>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', margin: '6px 0 10px' }}>
                <b>Target Topic:</b> {opt.content_expansion.target_topic} · <b>Rationale:</b> {opt.content_expansion.what_changed}
              </p>
              <div style={{ background: 'var(--bg)', borderLeft: '3px solid var(--primary)', padding: 14, borderRadius: 'var(--radius-xs)', fontSize: '0.87rem', lineHeight: 1.6 }}>
                {opt.content_expansion.improved_copy}
              </div>
            </div>
          )}

          {/* 5. Image Alt Text Fixes */}
          {opt.image_alts?.length > 0 && (
            <div className="studio-block">
              <h4 style={{ fontSize: '0.95rem', marginBottom: 10 }}>5. Image Alt Text Fixes</h4>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Image Source</th>
                      <th>Suggested Alt Text</th>
                      <th>Rationale</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {opt.image_alts.map((img, i) => (
                      <tr key={i}>
                        <td><code style={{ fontSize: '0.78rem' }}>{img.image_src}</code></td>
                        <td><b>{img.suggested_alt}</b></td>
                        <td><span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{img.context_rationale}</span></td>
                        <td><CopyButton text={img.suggested_alt} label="Copy" toastLabel="Alt Text" /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 6. Keyword Blueprint */}
          {opt.keyword_blueprint?.length > 0 && (
            <div className="studio-block">
              <h4 style={{ fontSize: '0.95rem', marginBottom: 10 }}>6. Strategic Keyword Placement Blueprint</h4>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Keyword</th>
                      <th>Status</th>
                      <th>Recommended Natural Placement</th>
                    </tr>
                  </thead>
                  <tbody>
                    {opt.keyword_blueprint.map((kw, i) => (
                      <tr key={i}>
                        <td><b>{kw.keyword}</b></td>
                        <td><StatusBadge value={kw.current_status} /></td>
                        <td>{kw.recommended_placement}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div style={{ marginTop: 16, background: 'var(--info-bg)', padding: '12px 14px', borderRadius: 'var(--radius-sm)', fontSize: '0.83rem', color: 'var(--info-text)' }}>
            <b>Safe Publishing Notice:</b> SEOVISTA never alters external website code automatically. Copy your approved improvements into your CMS and click <b>Run New Audit</b> to measure score progress.
          </div>

          {history.length > 0 && (
            <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
              <button type="button" className="btn-secondary btn-sm" onClick={() => setShowHistory(!showHistory)}>
                <History size={14} />
                <span>{showHistory ? 'Hide Optimization History' : `Optimization History (${history.length})`}</span>
              </button>
              {showHistory && (
                <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {history.map((h) => (
                    <div
                      key={h.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '8px 12px',
                        background: 'var(--bg)',
                        borderRadius: 'var(--radius-xs)',
                        fontSize: '0.82rem'
                      }}
                    >
                      <span>
                        <b>{new Date(h.created_at).toLocaleString()}</b> · Audit Score: {h.overall_score}/100
                      </span>
                      <button type="button" className="btn-secondary btn-sm" onClick={() => setOpt(h.improvements)}>
                        Load Version
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </>
  );
}

export function Audit() {
  const [searchParams] = useSearchParams();
  const initialSite = searchParams.get('site');
  const { sites, sid, setSid, loaded, reload } = useSites();
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);
  const [loadingLatest, setLoadingLatest] = useState(false);

  useEffect(() => {
    if (initialSite && sites.some((s) => String(s.id) === String(initialSite))) {
      setSid(initialSite);
    }
  }, [initialSite, sites.length]);

  useEffect(() => {
    if (!sid) return;
    setLoadingLatest(true);
    call(api.get(`/websites/${sid}/audits`))
      .then(async (list) => {
        if (list.length > 0) {
          const detail = await call(api.get(`/audits/${list[0].id}`));
          const prev = list[1];
          setRes({
            audit: detail.audit,
            issues: detail.issues,
            page_context: detail.audit.page_context,
            score_change: prev ? detail.audit.overall_score - prev.overall_score : null
          });
        } else {
          setRes(null);
        }
      })
      .catch(() => setRes(null))
      .finally(() => setLoadingLatest(false));
  }, [sid]);

  const run = async () => {
    if (!sid) return;
    setBusy(true);
    try {
      const d = await call(api.post(`/websites/${sid}/audit`));
      setRes(d);
      toast.success(`Audit completed: ${d.audit.overall_score}/100`);
      reload();
    } catch (e) {
      toast.error(e.message);
    }
    setBusy(false);
  };

  if (!loaded) return <PageSkeleton cards={4} />;

  const activeSite = sites.find((s) => String(s.id) === String(sid));

  return (
    <>
      <div className="card" style={{ padding: '16px 20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <span style={{ fontWeight: 600, fontSize: '0.86rem', color: 'var(--text-muted)' }}>Website:</span>
            <SiteSelect sites={sites} sid={sid} setSid={setSid} />
          </div>
          <button disabled={!sid || busy} onClick={run}>
            <Play size={14} />
            <span>{busy ? 'Running Audit…' : 'Run New Audit'}</span>
          </button>
        </div>
        <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: 8 }}>
          Single-page technical HTML analysis of the target URL. Server-fetched safely with SSRF protection.
        </p>
      </div>

      {loadingLatest ? (
        <PageSkeleton cards={4} />
      ) : res ? (
        <AuditView data={res} website={activeSite} onReAudit={run} auditing={busy} />
      ) : (
        <div className="card">
          <EmptyState
            icon={AlertCircle}
            title="No audit recorded yet"
            description="Run your first SEO audit on this website to inspect technical health, category scores, issues, and AI content improvements."
            action={
              <button disabled={!sid || busy} onClick={run}>
                <Play size={14} />
                <span>Start First SEO Audit</span>
              </button>
            }
          />
        </div>
      )}
    </>
  );
}
