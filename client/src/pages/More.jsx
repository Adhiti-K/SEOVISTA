import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import {
  LineChart,
  Line,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer
} from 'recharts';
import {
  Unlink,
  Link2,
  Search,
  RefreshCw,
  Plus,
  Edit3,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  Download,
  FileBarChart2,
  KeyRound,
  History as HistoryIcon,
  TrendingUp,
  User,
  ShieldCheck,
  GitCompare,
  Eye,
  ChevronDown,
  ChevronUp,
  ArrowUpRight,
  ArrowDownRight,
  Award,
  Activity,
  RotateCcw,
  Clock
} from 'lucide-react';
import api, { call } from '../services/api.js';
import { useSites, SiteSelect } from './Sites.jsx';
import {
  ScoreRing,
  StatusBadge,
  ProgressBar,
  Modal,
  ConfirmDialog,
  PageSkeleton,
  EmptyState,
  Favicon
} from '../components/ui.jsx';

const ft = (d) => new Date(d).toLocaleString();

const CHART_TOOLTIP_STYLE = {
  backgroundColor: '#101A2C',
  border: '1px solid rgba(148, 163, 184, 0.25)',
  borderRadius: 10,
  color: '#F8FAFC',
  fontSize: '0.82rem'
};

/* ==========================================================
   1. BROKEN LINK CHECKER
   ========================================================== */
export function BrokenLinks() {
  const { sites, sid, setSid, loaded } = useSites();
  const [d, setD] = useState(null);
  const [cat, setCat] = useState('');
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [recheckId, setRecheckId] = useState(0);

  const load = () =>
    sid &&
    call(api.get(`/websites/${sid}/links`, { params: { category: cat || undefined, q: q || undefined } }))
      .then(setD)
      .catch((e) => toast.error(e.message));

  useEffect(() => {
    load();
  }, [sid, cat]);

  const run = async () => {
    setBusy(true);
    try {
      const r = await call(api.post(`/websites/${sid}/links/check`));
      toast.success(`${r.checked} links scanned`);
      await load();
    } catch (e) {
      toast.error(e.message);
    }
    setBusy(false);
  };

  const re = async (id) => {
    setRecheckId(id);
    try {
      await call(api.post(`/links/${id}/recheck`));
      toast.success('Link status updated');
      await load();
    } catch (e) {
      toast.error(e.message);
    }
    setRecheckId(0);
  };

  if (!loaded) return <PageSkeleton cards={4} />;

  const activeSite = sites.find((s) => String(s.id) === String(sid));
  const sum = Object.fromEntries((d?.summary || []).map((x) => [x.category, x.n]));
  const total = Object.values(sum).reduce((a, b) => a + b, 0);
  const brokenCount = (sum.confirmed_broken || 0) + (sum.server_error || 0);
  const workingCount = sum.working || 0;
  const warnCount = (sum.redirected || 0) + (sum.blocked || 0) + (sum.timeout || 0);

  const pct = (n) => (total ? Math.round((n / total) * 100) : 0);

  const linkSeverity = (category) => {
    if (category === 'confirmed_broken' || category === 'server_error') return 'critical';
    if (category === 'redirected' || category === 'timeout' || category === 'blocked') return 'medium';
    if (category === 'working') return 'pass';
    return 'low';
  };

  return (
    <>
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <span style={{ fontWeight: 600, fontSize: '0.85rem', color: 'var(--text-muted)' }}>Website:</span>
            <SiteSelect sites={sites} sid={sid} setSid={setSid} />
          </div>
          <button disabled={!sid || busy} onClick={run}>
            <Unlink size={15} />
            <span>{busy ? 'Scanning Links…' : 'Scan Broken Links'}</span>
          </button>
        </div>
        <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: 8 }}>
          Checks up to 50 discovered links on the target page concurrently. Bot-blocked or timed-out endpoints are separated from confirmed broken URLs.
        </p>
      </div>

      {d && (
        <>
          <div className="kpi-grid">
            <div className="stat-card">
              <div className="stat-top">
                <span className="stat-label">Total Links Checked</span>
                <div className="stat-icon" style={{ background: 'var(--blue-soft)', color: 'var(--blue)' }}>
                  <Link2 size={17} />
                </div>
              </div>
              <div className="stat-value">{total}</div>
              <div className="stat-foot">Internal & external links</div>
            </div>
            <div className="stat-card">
              <div className="stat-top">
                <span className="stat-label">Working Links</span>
                <div className="stat-icon" style={{ background: 'var(--success-bg)', color: 'var(--success-text)' }}>
                  <CheckCircle2 size={17} />
                </div>
              </div>
              <div className="stat-value" style={{ color: 'var(--success-text)' }}>{workingCount}</div>
              <div className="stat-foot">{pct(workingCount)}% healthy 2xx</div>
            </div>
            <div className="stat-card">
              <div className="stat-top">
                <span className="stat-label">Broken Links</span>
                <div className="stat-icon" style={{ background: 'var(--danger-bg)', color: 'var(--danger-text)' }}>
                  <Unlink size={17} />
                </div>
              </div>
              <div className="stat-value" style={{ color: 'var(--danger-text)' }}>{brokenCount}</div>
              <div className="stat-foot">Confirmed 4xx / 5xx errors</div>
            </div>
            <div className="stat-card">
              <div className="stat-top">
                <span className="stat-label">Redirects & Warnings</span>
                <div className="stat-icon" style={{ background: 'var(--warning-bg)', color: 'var(--warning-text)' }}>
                  <AlertTriangle size={17} />
                </div>
              </div>
              <div className="stat-value" style={{ color: 'var(--warning-text)' }}>{warnCount}</div>
              <div className="stat-foot">3xx redirects, blocks & timeouts</div>
            </div>
          </div>

          {/* Visual Link Health Distribution Bar */}
          {total > 0 && (
            <div className="card" style={{ padding: '16px 20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, fontSize: '0.82rem' }}>
                <b>Link Health Distribution</b>
                <span style={{ color: 'var(--text-muted)' }}>
                  {workingCount} Working · {warnCount} Warnings · {brokenCount} Broken
                </span>
              </div>
              <div style={{ height: 10, borderRadius: 99, overflow: 'hidden', display: 'flex', background: 'var(--surface-2)' }}>
                {workingCount > 0 && <div style={{ width: `${(workingCount / total) * 100}%`, background: 'var(--success)' }} />}
                {warnCount > 0 && <div style={{ width: `${(warnCount / total) * 100}%`, background: 'var(--warning)' }} />}
                {brokenCount > 0 && <div style={{ width: `${(brokenCount / total) * 100}%`, background: 'var(--danger)' }} />}
              </div>
            </div>
          )}

          <div className="card">
            <div className="card-header">
              <div className="tabs-bar" style={{ marginBottom: 0 }}>
                {[
                  ['', 'All'],
                  ['confirmed_broken', 'Broken'],
                  ['server_error', 'Server Error'],
                  ['working', 'Working'],
                  ['redirected', 'Redirected'],
                  ['blocked', 'Blocked'],
                  ['timeout', 'Timeout']
                ].map(([val, lbl]) => (
                  <button
                    key={val}
                    type="button"
                    className={`tab-btn ${cat === val ? 'active' : ''}`}
                    onClick={() => setCat(val)}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <div style={{ position: 'relative', minWidth: 220 }}>
                  <Search size={14} className="topbar-search-icon" />
                  <input
                    placeholder="Filter URL…"
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && load()}
                    style={{ paddingLeft: 32, width: '100%' }}
                  />
                </div>
                <button type="button" className="btn-secondary btn-sm" onClick={load}>Apply</button>
              </div>
            </div>

            {!d.links.length ? (
              <EmptyState
                icon={Unlink}
                title="No link check results"
                description='Click "Scan Broken Links" above or switch your active status filter.'
              />
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Target URL</th>
                      <th>Source Page</th>
                      <th>Type</th>
                      <th>HTTP Code</th>
                      <th>Severity</th>
                      <th>Status</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {d.links.map((l) => (
                      <tr key={l.id}>
                        <td style={{ maxWidth: 320, wordBreak: 'break-all' }}>
                          <a href={l.url} target="_blank" rel="noreferrer" style={{ fontWeight: 600, fontSize: '0.84rem' }}>
                            {l.url}
                          </a>
                          {l.detail && <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 2 }}>{l.detail}</div>}
                        </td>
                        <td style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                          {l.source_page || activeSite?.url || 'Homepage'}
                        </td>
                        <td>
                          <span className={`badge ${l.is_internal ? 'badge-primary' : 'badge-neutral'}`}>
                            {l.is_internal ? 'Internal' : 'External'}
                          </span>
                        </td>
                        <td>
                          <b className="tabular-nums">{l.status_code ?? '–'}</b>
                        </td>
                        <td>
                          <StatusBadge value={linkSeverity(l.category)} />
                        </td>
                        <td>
                          <StatusBadge value={l.category} />
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn-secondary btn-sm"
                            disabled={recheckId === l.id}
                            onClick={() => re(l.id)}
                          >
                            <RefreshCw size={12} />
                            <span>{recheckId === l.id ? 'Checking…' : 'Recheck'}</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </>
  );
}

/* ==========================================================
   2. KEYWORD RESEARCH / MANAGER
   ========================================================== */
export function Keywords() {
  const { sites, sid, setSid, loaded } = useSites();
  const [l, setL] = useState([]);
  const [q, setQ] = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [f, setF] = useState({ keyword: '', category: 'primary', notes: '' });
  const [editKw, setEditKw] = useState(null);
  const [editForm, setEditForm] = useState({ keyword: '', category: 'primary', notes: '' });
  const [delTarget, setDelTarget] = useState(null);
  const [research, setResearch] = useState(null);
  const [researching, setResearching] = useState(false);
  const C = ['primary', 'secondary', 'long-tail', 'local', 'informational', 'commercial'];

  const load = () =>
    call(api.get('/keywords', { params: { q: q || undefined } }))
      .then(setL)
      .catch((e) => toast.error(e.message));

  useEffect(() => {
    load();
  }, []);

  const add = async (e) => {
    e.preventDefault();
    try {
      await call(api.post(`/websites/${sid}/keywords`, f));
      setF({ ...f, keyword: '', notes: '' });
      toast.success('Keyword added');
      load();
    } catch (x) {
      toast.error(x.message);
    }
  };

  const saveEdit = async (e) => {
    e.preventDefault();
    try {
      await call(api.patch('/keywords/' + editKw.id, editForm));
      toast.success('Keyword updated');
      setEditKw(null);
      load();
    } catch (x) {
      toast.error(x.message);
    }
  };

  const confirmDel = async () => {
    try {
      await call(api.delete('/keywords/' + delTarget.id));
      toast.success('Keyword deleted');
      setDelTarget(null);
      load();
    } catch (x) {
      toast.error(x.message);
    }
  };

  if (!loaded) return <PageSkeleton cards={4} />;

  const visible = catFilter ? l.filter((k) => k.category === catFilter) : l;
  const primaryCount = l.filter((k) => k.category === 'primary').length;
  const commercialCount = l.filter((k) => k.category === 'commercial' || k.category === 'local').length;
  const infoCount = l.filter((k) => k.category === 'informational' || k.category === 'long-tail').length;

  return (
    <>
      <div className="kpi-grid">
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Total Tracked Keywords</span>
            <div className="stat-icon" style={{ background: 'var(--cyan-soft)', color: 'var(--cyan)' }}>
              <KeyRound size={17} />
            </div>
          </div>
          <div className="stat-value">{l.length}</div>
          <div className="stat-foot">Across all websites</div>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Primary Head Terms</span>
            <div className="stat-icon" style={{ background: 'var(--primary-soft)', color: '#A5B4FC' }}>
              <Award size={17} />
            </div>
          </div>
          <div className="stat-value">{primaryCount}</div>
          <div className="stat-foot">Core focus keywords</div>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Commercial & Local</span>
            <div className="stat-icon" style={{ background: 'var(--success-bg)', color: 'var(--success-text)' }}>
              <TrendingUp size={17} />
            </div>
          </div>
          <div className="stat-value">{commercialCount}</div>
          <div className="stat-foot">High-intent buying terms</div>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Info & Long-Tail</span>
            <div className="stat-icon" style={{ background: 'var(--blue-soft)', color: 'var(--blue)' }}>
              <Activity size={17} />
            </div>
          </div>
          <div className="stat-value">{infoCount}</div>
          <div className="stat-foot">Editorial & discovery terms</div>
        </div>
      </div>

      <form className="card" onSubmit={add}>
        <div className="card-header" style={{ marginBottom: 12 }}>
          <div>
            <div className="card-title">
              <KeyRound size={17} color="var(--cyan)" />
              <span>Track New Target Keyword</span>
            </div>
            <div className="card-subtitle">
              Organize target keywords per website to power AI Content Studio & Competitor Overlap checks.
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <SiteSelect sites={sites} sid={sid} setSid={setSid} />
          <input
            required
            placeholder="Keyword phrase (e.g. specialty coffee roasters)"
            value={f.keyword}
            onChange={(e) => setF({ ...f, keyword: e.target.value })}
            style={{ flex: '1 1 220px' }}
          />
          <select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
            {C.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <input
            placeholder="Optional notes"
            value={f.notes}
            onChange={(e) => setF({ ...f, notes: e.target.value })}
            style={{ flex: '1 1 160px' }}
          />
          <button disabled={!sid}>
            <Plus size={15} />
            <span>Add Keyword</span>
          </button>
          <button
            type="button"
            className="btn-secondary"
            disabled={!sid || researching}
            onClick={async () => {
              setResearching(true);
              try {
                const res = await call(api.post(`/websites/${sid}/keywords/research`, { keyword: f.keyword.trim() || undefined }));
                setResearch(res);
                toast.success('Live keyword research completed');
              } catch (x) {
                toast.error(x.message);
              }
              setResearching(false);
            }}
          >
            <Search size={15} />
            <span>{researching ? 'Researching…' : 'Discover Related (SerpAPI)'}</span>
          </button>
        </div>
      </form>

      {research && (
        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">
                <Search size={17} color="var(--cyan)" />
                <span>SerpAPI Keyword Research: "{research.seed_keyword}"</span>
              </div>
              <div className="card-subtitle">
                Genuine Google organic results & related terms. Volume, Keyword Difficulty, and CPC are marked Unavailable (not provided by organic SERP API).
              </div>
            </div>
            <span className="badge badge-neutral">Volume / CPC / KD: Unavailable</span>
          </div>
          {research.related_searches?.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
              {research.related_searches.map((rs, idx) => (
                <button
                  key={idx}
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() => setF({ ...f, keyword: rs.keyword, notes: rs.relevance })}
                  title={`${rs.relevance} — click to populate Add Keyword`}
                >
                  <Plus size={12} />
                  <span>{rs.keyword}</span>
                </button>
              ))}
            </div>
          )}
          {research.organic_results?.length > 0 && (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Ranking Title</th>
                    <th>Domain</th>
                  </tr>
                </thead>
                <tbody>
                  {research.organic_results.slice(0, 5).map((o, idx) => (
                    <tr key={idx}>
                      <td className="tabular-nums">{o.position}</td>
                      <td>
                        <a href={o.link} target="_blank" rel="noreferrer">{o.title}</a>
                      </td>
                      <td><span className="badge badge-neutral">{o.domain}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <div className="card">
        <div className="card-header">
          <div className="tabs-bar" style={{ marginBottom: 0 }}>
            <button type="button" className={`tab-btn ${catFilter === '' ? 'active' : ''}`} onClick={() => setCatFilter('')}>
              All ({l.length})
            </button>
            {C.map((c) => (
              <button
                key={c}
                type="button"
                className={`tab-btn ${catFilter === c ? 'active' : ''}`}
                onClick={() => setCatFilter(c)}
              >
                {c}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <div style={{ position: 'relative' }}>
              <Search size={14} className="topbar-search-icon" />
              <input
                placeholder="Search keywords…"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && load()}
                style={{ paddingLeft: 32 }}
              />
            </div>
            <button type="button" className="btn-secondary btn-sm" onClick={load}>Search</button>
          </div>
        </div>

        {!visible.length ? (
          <EmptyState
            icon={KeyRound}
            title="No tracked keywords found"
            description="Add keywords above or clear your active filter to view tracked terms."
          />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Keyword</th>
                  <th>Intent / Category</th>
                  <th>Website</th>
                  <th>Notes</th>
                  <th>Added</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {visible.map((k) => (
                  <tr key={k.id}>
                    <td><b>{k.keyword}</b></td>
                    <td><span className="badge badge-cyan">{k.category}</span></td>
                    <td>{k.website_name}</td>
                    <td style={{ color: 'var(--text-muted)' }}>{k.notes || '–'}</td>
                    <td className="tabular-nums">{new Date(k.created_at).toLocaleDateString()}</td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: 6 }}>
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() => {
                            setEditKw(k);
                            setEditForm({ keyword: k.keyword, category: k.category, notes: k.notes || '' });
                          }}
                        >
                          <Edit3 size={14} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          style={{ color: 'var(--danger-text)' }}
                          onClick={() => setDelTarget(k)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={!!editKw}
        onClose={() => setEditKw(null)}
        title="Edit Keyword"
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setEditKw(null)}>Cancel</button>
            <button type="submit" form="edit-kw-form">Save Changes</button>
          </>
        }
      >
        <form id="edit-kw-form" onSubmit={saveEdit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <label className="form-label">Keyword</label>
            <input required value={editForm.keyword} onChange={(e) => setEditForm({ ...editForm, keyword: e.target.value })} style={{ width: '100%' }} />
          </div>
          <div>
            <label className="form-label">Category</label>
            <select value={editForm.category} onChange={(e) => setEditForm({ ...editForm, category: e.target.value })} style={{ width: '100%' }}>
              {C.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label className="form-label">Notes</label>
            <input value={editForm.notes} onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })} style={{ width: '100%' }} />
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!delTarget}
        onClose={() => setDelTarget(null)}
        onConfirm={confirmDel}
        title="Delete Keyword"
        confirmText="Delete"
        message={`Delete keyword "${delTarget?.keyword}" from your tracking list?`}
      />
    </>
  );
}

/* ==========================================================
   3. SEO ISSUES MANAGER
   ========================================================== */
export function Issues() {
  const [l, setL] = useState([]);
  const [loading, setLoading] = useState(true);
  const [f, setF] = useState({ severity: '', category: '', status: '', source: '', sort: 'priority', q: '' });
  const [open, setOpen] = useState(null);
  const [issueHistory, setIssueHistory] = useState({});

  const load = () => {
    setLoading(true);
    call(api.get('/issues', { params: Object.fromEntries(Object.entries(f).filter(([, v]) => v)) }))
      .then(setL)
      .catch((e) => toast.error(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [f.severity, f.category, f.status, f.source, f.sort]);

  const toggleDetails = async (id) => {
    if (open === id) {
      setOpen(null);
      return;
    }
    setOpen(id);
    try {
      const hist = await call(api.get(`/issues/${id}/history`));
      setIssueHistory((prev) => ({ ...prev, [id]: hist }));
    } catch {
      setIssueHistory((prev) => ({ ...prev, [id]: [] }));
    }
  };

  const setStatus = async (id, status) => {
    try {
      await call(api.patch('/issues/' + id, { status }));
      toast.success('Issue status updated');
      if (open === id) {
        const hist = await call(api.get(`/issues/${id}/history`)).catch(() => []);
        setIssueHistory((prev) => ({ ...prev, [id]: hist }));
      }
      load();
    } catch (e) {
      toast.error(e.message);
    }
  };

  const resetFilters = () => setF({ severity: '', category: '', status: '', source: '', sort: 'priority', q: '' });

  const Sel = ({ k, o, label, labels = {} }) => (
    <select value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })}>
      <option value="">All {label}</option>
      {o.map((x) => (
        <option key={x} value={x}>{labels[x] || x.replace('_', ' ')}</option>
      ))}
    </select>
  );

  const critHigh = l.filter((i) => i.severity === 'critical' || i.severity === 'high').length;
  const inProg = l.filter((i) => i.status === 'in_progress').length;
  const resolved = l.filter((i) => i.status === 'resolved').length;
  const resPct = l.length ? Math.round((resolved / l.length) * 100) : 0;

  return (
    <>
      <div className="kpi-grid">
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Matching Issues</span>
            <div className="stat-icon" style={{ background: 'var(--blue-soft)', color: 'var(--blue)' }}>
              <AlertTriangle size={17} />
            </div>
          </div>
          <div className="stat-value">{l.length}</div>
          <div className="stat-foot">Filtered result set</div>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Critical & High</span>
            <div className="stat-icon" style={{ background: 'var(--danger-bg)', color: 'var(--danger-text)' }}>
              <AlertTriangle size={17} />
            </div>
          </div>
          <div className="stat-value" style={{ color: 'var(--danger-text)' }}>{critHigh}</div>
          <div className="stat-foot">Highest ranking impact</div>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">In Progress</span>
            <div className="stat-icon" style={{ background: 'var(--warning-bg)', color: 'var(--warning-text)' }}>
              <Clock size={17} />
            </div>
          </div>
          <div className="stat-value" style={{ color: 'var(--warning-text)' }}>{inProg}</div>
          <div className="stat-foot">Currently being fixed</div>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Resolved Rate</span>
            <div className="stat-icon" style={{ background: 'var(--success-bg)', color: 'var(--success-text)' }}>
              <CheckCircle2 size={17} />
            </div>
          </div>
          <div className="stat-value" style={{ color: 'var(--success-text)' }}>{resPct}%</div>
          <ProgressBar value={resPct} />
        </div>
      </div>

      <div className="card">
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <Sel k="source" label="Sources" o={['seo', 'performance', 'broken_links']} labels={{ seo: 'SEO Audit', performance: 'Performance', broken_links: 'Broken Links' }} />
          <Sel k="severity" label="Severities" o={['critical', 'high', 'medium', 'low']} />
          <Sel k="category" label="Categories" o={['metadata', 'headings', 'images', 'technical', 'links', 'content']} />
          <Sel k="status" label="Statuses" o={['open', 'in_progress', 'resolved']} labels={{ open: 'Pending', in_progress: 'In Progress', resolved: 'Resolved' }} />
          <select value={f.sort} onChange={(e) => setF({ ...f, sort: e.target.value })}>
            <option value="priority">Sort: Priority</option>
            <option value="date">Sort: Newest</option>
          </select>
          <div style={{ position: 'relative', flex: '1 1 200px' }}>
            <Search size={14} className="topbar-search-icon" />
            <input
              placeholder="Search issues…"
              value={f.q}
              onChange={(e) => setF({ ...f, q: e.target.value })}
              onKeyDown={(e) => e.key === 'Enter' && load()}
              style={{ width: '100%', paddingLeft: 32 }}
            />
          </div>
          <button type="button" className="btn-secondary btn-sm" onClick={load}>Filter</button>
          {(f.severity || f.category || f.status || f.source || f.q) && (
            <button type="button" className="btn-ghost btn-sm" onClick={resetFilters}>
              <RotateCcw size={13} /> Reset
            </button>
          )}
        </div>
        <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: 8 }}>
          Unified issues from SEO audits, PageSpeed diagnostics, and broken link scans. Re-running scans automatically marks fixed issues as Resolved.
        </p>
      </div>

      <div className="card">
        {loading ? (
          <PageSkeleton cards={2} />
        ) : !l.length ? (
          <EmptyState
            icon={CheckCircle2}
            title="No matching issues"
            description="No SEO issues match the selected filters."
          />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Issue</th>
                  <th>Source</th>
                  <th>Priority</th>
                  <th>Severity</th>
                  <th>Website</th>
                  <th>Workflow Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {l.map((i) => (
                  <React.Fragment key={i.id}>
                    <tr>
                      <td>
                        <button
                          type="button"
                          className="btn-ghost btn-sm"
                          style={{ padding: 0, color: 'var(--text-strong)', fontWeight: 600 }}
                          onClick={() => toggleDetails(i.id)}
                        >
                          <span>{i.title}</span>
                          {open === i.id ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                        </button>
                      </td>
                      <td>
                        <span className="badge badge-neutral">
                          {i.source === 'broken_links' ? 'Links' : i.source === 'performance' ? 'Perf' : 'SEO'}
                        </span>
                      </td>
                      <td>
                        <span className="badge badge-info">P{i.priority || 3}</span>
                      </td>
                      <td><StatusBadge value={i.severity} /></td>
                      <td style={{ fontWeight: 500 }}>{i.website_name}</td>
                      <td>
                        <select
                          value={i.status}
                          onChange={(e) => setStatus(i.id, e.target.value)}
                          style={{ padding: '5px 8px', fontSize: '0.8rem' }}
                        >
                          <option value="open">Pending</option>
                          <option value="in_progress">In Progress</option>
                          <option value="resolved">Resolved</option>
                        </select>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn-secondary btn-sm"
                          onClick={() => toggleDetails(i.id)}
                        >
                          Details
                        </button>
                      </td>
                    </tr>
                    {open === i.id && (
                      <tr>
                        <td colSpan="7" style={{ background: 'var(--surface-2)' }}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: '0.83rem' }}>
                            <div><b>Observation:</b> {i.description}</div>
                            <div style={{ color: 'var(--cyan)' }}><b>Recommended Fix:</b> {i.recommendation}</div>
                            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                              Category: {i.category} · Detected {ft(i.detected_at)}
                              {i.resolved_at ? ` · Resolved ${ft(i.resolved_at)}` : ''} · Affected URL: {i.affected_url}
                            </div>
                            {Array.isArray(issueHistory[i.id]) && issueHistory[i.id].length > 0 && (
                              <div style={{ marginTop: 6, paddingTop: 6, borderTop: '1px solid var(--border)' }}>
                                <b style={{ fontSize: '0.76rem' }}>Resolution History:</b>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 3, marginTop: 4 }}>
                                  {issueHistory[i.id].map((h) => (
                                    <div key={h.id} style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                                      • {new Date(h.created_at).toLocaleString()} — {h.old_status ? `${h.old_status} → ` : ''}{h.new_status} ({h.changed_by}): {h.note}
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}

/* ==========================================================
   4. SEO HISTORY
   ========================================================== */
export function History() {
  const { sites, sid, setSid, loaded } = useSites();
  const [l, setL] = useState([]);
  const [sort, setSort] = useState('date');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [q, setQ] = useState('');
  const [pick, setPick] = useState([]);
  const [cmp, setCmp] = useState(null);
  const [det, setDet] = useState(null);
  const [delAudit, setDelAudit] = useState(null);

  const loadHistory = () => {
    if (!sid) return;
    call(
      api.get('/audits', {
        params: {
          website_id: sid,
          sort,
          from: from || undefined,
          to: to || undefined,
          q: q.trim() || undefined
        }
      })
    )
      .then(setL)
      .catch((e) => toast.error(e.message));
  };

  useEffect(() => {
    loadHistory();
    setCmp(null);
    setPick([]);
  }, [sid, sort, from, to]);

  const tog = (id) => setPick((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id].slice(-2)));

  if (!loaded) return <PageSkeleton cards={4} />;

  const byDateDesc = [...l].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  const scoredAudits = l.filter((a) => a.overall_score != null);
  const latestScore = byDateDesc[0]?.overall_score ?? null;
  const bestScore = scoredAudits.length ? Math.max(...scoredAudits.map((a) => a.overall_score)) : null;
  const avgScore = scoredAudits.length ? Math.round(scoredAudits.reduce((s, a) => s + a.overall_score, 0) / scoredAudits.length) : null;

  const chartData = [...byDateDesc]
    .reverse()
    .filter((a) => a.overall_score != null)
    .map((a) => ({
      date: new Date(a.created_at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }),
      score: a.overall_score
    }));

  return (
    <>
      <div className="kpi-grid">
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Total Audits</span>
            <div className="stat-icon" style={{ background: 'var(--blue-soft)', color: 'var(--blue)' }}>
              <HistoryIcon size={17} />
            </div>
          </div>
          <div className="stat-value">{l.length}</div>
          <div className="stat-foot">Stored site snapshots</div>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Latest Score</span>
            <div className="stat-icon" style={{ background: 'var(--cyan-soft)', color: 'var(--cyan)' }}>
              <Activity size={17} />
            </div>
          </div>
          <div className="stat-value">{latestScore != null ? `${latestScore}/100` : '–'}</div>
          <div className="stat-foot">Most recent check</div>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Best Recorded</span>
            <div className="stat-icon" style={{ background: 'var(--success-bg)', color: 'var(--success-text)' }}>
              <Award size={17} />
            </div>
          </div>
          <div className="stat-value" style={{ color: 'var(--success-text)' }}>{bestScore != null ? `${bestScore}/100` : '–'}</div>
          <div className="stat-foot">Peak historical health</div>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Average Score</span>
            <div className="stat-icon" style={{ background: 'var(--primary-soft)', color: '#A5B4FC' }}>
              <TrendingUp size={17} />
            </div>
          </div>
          <div className="stat-value">{avgScore != null ? `${avgScore}/100` : '–'}</div>
          <div className="stat-foot">Across selected period</div>
        </div>
      </div>

      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <SiteSelect sites={sites} sid={sid} setSid={setSid} />
            <select value={sort} onChange={(e) => setSort(e.target.value)}>
              <option value="date">Newest First</option>
              <option value="score">Highest Score</option>
            </select>
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} title="From date" />
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} title="To date" />
            <div style={{ position: 'relative' }}>
              <Search size={14} className="topbar-search-icon" />
              <input
                placeholder="Search site or status…"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && loadHistory()}
                style={{ paddingLeft: 32 }}
              />
            </div>
            <button type="button" className="btn-secondary btn-sm" onClick={loadHistory}>Filter</button>
          </div>

          <button
            disabled={pick.length !== 2}
            onClick={async () => {
              try {
                setCmp(await call(api.get('/audits/compare', { params: { a: pick[0], b: pick[1] } })));
              } catch (e) {
                toast.error(e.message);
              }
            }}
          >
            <GitCompare size={15} />
            <span>Compare Selected ({pick.length}/2)</span>
          </button>
        </div>
      </div>

      {chartData.length > 0 && (
        <div className="card">
          <div className="card-header">
            <div className="card-title">
              <HistoryIcon size={17} color="var(--cyan)" />
              <span>Historical SEO Score Trend</span>
            </div>
          </div>
          <div style={{ height: 245 }}>
            <ResponsiveContainer>
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="histGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#22D3EE" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#22D3EE" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 12, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                <Area type="monotone" dataKey="score" stroke="#22D3EE" strokeWidth={2.5} fill="url(#histGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      <div className="card">
        <div className="card-header">
          <div className="card-title">Audit Records ({l.length})</div>
          <div className="card-subtitle">Select any 2 records to inspect score changes and resolved issues.</div>
        </div>

        {!l.length ? (
          <EmptyState
            icon={HistoryIcon}
            title="No audit history yet"
            description="Run an SEO audit on this website to begin tracking historical scores."
          />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th style={{ width: 40 }} />
                  <th>Audit Date</th>
                  <th>Website</th>
                  <th>Overall Score</th>
                  <th>Issues Detected</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {l.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <input
                        type="checkbox"
                        checked={pick.includes(a.id)}
                        onChange={() => tog(a.id)}
                        style={{ width: 15, height: 15, accentColor: 'var(--cyan)' }}
                      />
                    </td>
                    <td className="tabular-nums">{ft(a.created_at)}</td>
                    <td><b>{a.name}</b></td>
                    <td>
                      <span className={`badge ${a.overall_score == null ? 'badge-neutral' : a.overall_score >= 80 ? 'badge-success' : a.overall_score >= 50 ? 'badge-warning' : 'badge-danger'}`}>
                        {a.overall_score != null ? `${a.overall_score}/100` : (a.audit_status || 'Not Auditable')}
                      </span>
                    </td>
                    <td>{a.issue_count}</td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: 6 }}>
                        <button
                          type="button"
                          className="btn-secondary btn-sm"
                          onClick={async () => setDet(await call(api.get('/audits/' + a.id)))}
                        >
                          <Eye size={13} />
                          <span>Inspect</span>
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          title="Delete audit record"
                          style={{ color: 'var(--danger-text)' }}
                          onClick={() => setDelAudit(a)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Audit Comparison Modal */}
      <Modal open={!!cmp} onClose={() => setCmp(null)} title="Audit Score Comparison" size="lg">
        {cmp && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="card-subtle" style={{ display: 'flex', alignItems: 'center', gap: 16, padding: 16 }}>
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Previous Audit</div>
                <b style={{ fontSize: '1.35rem' }}>{cmp.previous != null ? `${cmp.previous}/100` : 'Not Auditable'}</b>
              </div>
              <span style={{ fontSize: '1.2rem', color: 'var(--text-muted)' }}>→</span>
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Newer Audit</div>
                <b style={{ fontSize: '1.35rem' }}>{cmp.current != null ? `${cmp.current}/100` : 'Not Auditable'}</b>
              </div>
              <span className={`badge ${cmp.difference == null ? 'badge-neutral' : cmp.difference >= 0 ? 'badge-success' : 'badge-danger'}`} style={{ marginLeft: 'auto' }}>
                {cmp.difference == null ? 'N/A' : `${cmp.difference >= 0 ? '+' : ''}${cmp.difference} points`}
              </span>
            </div>
            <div className="grid-2" style={{ marginBottom: 0 }}>
              <div style={{ background: 'var(--success-bg)', border: '1px solid var(--success-border)', padding: 12, borderRadius: 'var(--radius-xs)' }}>
                <b style={{ color: 'var(--success-text)', fontSize: '0.84rem' }}>Resolved Issues ({cmp.resolved.length})</b>
                <p style={{ fontSize: '0.82rem', marginTop: 4 }}>{cmp.resolved.join(', ') || 'None'}</p>
              </div>
              <div style={{ background: 'var(--danger-bg)', border: '1px solid var(--danger-border)', padding: 12, borderRadius: 'var(--radius-xs)' }}>
                <b style={{ color: 'var(--danger-text)', fontSize: '0.84rem' }}>Newly Detected ({cmp.newly_detected.length})</b>
                <p style={{ fontSize: '0.82rem', marginTop: 4 }}>{cmp.newly_detected.join(', ') || 'None'}</p>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Audit Snapshot Inspection Modal */}
      <Modal
        open={!!det}
        onClose={() => setDet(null)}
        title={det ? `Audit Snapshot — ${det.audit.overall_score != null ? `${det.audit.overall_score}/100` : (det.audit.audit_status || 'Not Auditable')}` : ''}
        subtitle={det ? ft(det.audit.created_at) : ''}
        size="lg"
      >
        {det && (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Factor</th>
                  <th>Status</th>
                  <th>Observation</th>
                </tr>
              </thead>
              <tbody>
                {det.audit.results.map((c, i) => (
                  <tr key={i}>
                    <td><b style={{ textTransform: 'uppercase', fontSize: '0.8rem' }}>{c.id}</b></td>
                    <td><StatusBadge value={c.status} /></td>
                    <td>{c.detail || 'Checked'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={!!delAudit}
        onClose={() => setDelAudit(null)}
        onConfirm={async () => {
          try {
            await call(api.delete('/audits/' + delAudit.id));
            toast.success('Audit deleted from history');
            setDelAudit(null);
            loadHistory();
          } catch (e) {
            toast.error(e.message);
          }
        }}
        title="Delete audit snapshot?"
        message="This permanently removes this historical audit snapshot and its linked issue rows from PostgreSQL."
        confirmText="Delete Audit"
      />
    </>
  );
}

/* ==========================================================
   5. IMPROVEMENT TRACKING (SCORE PROGRESS)
   ========================================================== */
export function Improvement() {
  const { sites, sid, setSid, loaded } = useSites();
  const [d, setD] = useState(null);

  useEffect(() => {
    if (sid) call(api.get(`/websites/${sid}/improvement`)).then(setD).catch((e) => toast.error(e.message));
  }, [sid]);

  if (!loaded) return <PageSkeleton cards={2} />;
  const s = d?.summary;

  return (
    <>
      <div className="card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <span style={{ fontWeight: 600, fontSize: '0.85rem', color: 'var(--text-muted)' }}>Website:</span>
          <SiteSelect sites={sites} sid={sid} setSid={setSid} />
        </div>
      </div>

      {d && (
        <div className="card">
          <div className="card-header">
            <div className="card-title">
              <TrendingUp size={18} color="var(--cyan)" />
              <span>Measured Score Progression</span>
            </div>
          </div>

          <div style={{ height: 255, marginBottom: 22 }}>
            <ResponsiveContainer>
              <LineChart data={d.history.filter((h) => h.overall_score != null).map((h) => ({ date: new Date(h.created_at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }), score: h.overall_score }))}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 12, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                <Line type="monotone" dataKey="score" stroke="#22D3EE" strokeWidth={2.5} dot={{ r: 4, fill: '#22D3EE', stroke: '#6957E8', strokeWidth: 1.5 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>

          {s ? (
            <>
              <div className="kpi-grid" style={{ marginBottom: 18 }}>
                <div className="stat-card">
                  <div className="stat-label">Previous Score</div>
                  <div className="stat-value">{s.previous != null ? `${s.previous}/100` : 'N/A'}</div>
                </div>
                <div className="stat-card">
                  <div className="stat-label">Current Score</div>
                  <div className="stat-value" style={{ color: 'var(--cyan)' }}>{s.current != null ? `${s.current}/100` : 'N/A'}</div>
                </div>
                <div className="stat-card">
                  <div className="stat-label">Net Change</div>
                  <div className="stat-value" style={{ color: s.difference == null ? 'var(--text-muted)' : s.difference >= 0 ? 'var(--success-text)' : 'var(--danger-text)', display: 'flex', alignItems: 'center', gap: 4 }}>
                    {s.difference != null && (s.difference >= 0 ? <ArrowUpRight size={22} /> : <ArrowDownRight size={22} />)}
                    {s.difference == null ? '–' : s.difference >= 0 ? `+${s.difference}` : s.difference}
                  </div>
                </div>
                <div className="stat-card">
                  <div className="stat-label">Resolved Issues</div>
                  <div className="stat-value" style={{ color: 'var(--success-text)' }}>{s.resolved.length}</div>
                  <div className="stat-foot">{s.newly_detected.length} newly detected</div>
                </div>
              </div>

              <h4 style={{ fontSize: '0.9rem', marginBottom: 10 }}>Category-Level Changes</h4>
              <div className="grid-3" style={{ marginBottom: 14 }}>
                {Object.entries(s.category_changes).map(([k, v]) => (
                  <div key={k} className="card-subtle" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ textTransform: 'capitalize', fontWeight: 600 }}>{k}</span>
                    <span className={`badge ${v == null ? 'badge-neutral' : v > 0 ? 'badge-success' : v < 0 ? 'badge-danger' : 'badge-neutral'}`}>
                      {v == null ? 'n/a' : (v >= 0 ? '+' : '') + v}
                    </span>
                  </div>
                ))}
              </div>
              <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>{s.note}</p>
            </>
          ) : (
            <EmptyState
              icon={TrendingUp}
              title="Run a second audit to measure progress"
              description={d.message || 'At least two audits are required to calculate score improvements.'}
            />
          )}
        </div>
      )}
    </>
  );
}

/* ==========================================================
   6. REPORTS (LIVE REPORT PREVIEW + JSPDF EXPORT)
   ========================================================== */
export function Reports() {
  const { sites, sid, setSid, loaded } = useSites();
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(null);
  const [loadingPreview, setLoadingPreview] = useState(false);

  useEffect(() => {
    if (!sid) return;
    setLoadingPreview(true);
    Promise.all([
      call(api.get(`/websites/${sid}/audits`)),
      call(api.get(`/websites/${sid}/competitors`)).catch(() => null),
      call(api.get(`/websites/${sid}/improvement`)).catch(() => null),
      call(api.get(`/websites/${sid}/links`)).catch(() => null),
      call(api.get(`/websites/${sid}/performance`)).catch(() => [])
    ])
      .then(async ([audits, comps, imp, linksRes, perfRes]) => {
        if (!audits.length) {
          setPreview(null);
          return;
        }
        const latestDetail = await call(api.get(`/audits/${audits[0].id}`));
        setPreview({
          audit: latestDetail.audit,
          issues: latestDetail.issues,
          competitors: comps?.saved || [],
          improvement: imp?.summary || null,
          links: linksRes?.links || [],
          perf: Array.isArray(perfRes) ? perfRes[0] || null : null
        });
      })
      .catch(() => setPreview(null))
      .finally(() => setLoadingPreview(false));
  }, [sid]);

  const dl = async () => {
    setBusy(true);
    try {
      const r = await api.get(`/websites/${sid}/report.pdf`, { responseType: 'blob' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(r.data);
      a.download = `seovista-report-${sid}.pdf`;
      a.click();
      toast.success('PDF report downloaded');
    } catch (e) {
      toast.error(e.response?.status === 409 ? 'Run an audit first' : 'Could not generate report');
    }
    setBusy(false);
  };

  if (!loaded) return <PageSkeleton cards={2} />;
  const activeSite = sites.find((s) => String(s.id) === String(sid));

  return (
    <>
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <span style={{ fontWeight: 600, fontSize: '0.85rem', color: 'var(--text-muted)' }}>Website:</span>
            <SiteSelect sites={sites} sid={sid} setSid={setSid} />
          </div>
          <button disabled={!sid || busy || !preview} onClick={dl}>
            <Download size={15} />
            <span>{busy ? 'Generating PDF…' : 'Download PDF Report'}</span>
          </button>
        </div>
        <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: 8 }}>
          Client-ready PDF export compiled via jsPDF from your latest stored SEO audit, issues, improvement metrics, and competitor comparison.
        </p>
      </div>

      {loadingPreview ? (
        <PageSkeleton cards={2} />
      ) : !preview ? (
        <div className="card">
          <EmptyState
            icon={FileBarChart2}
            title="No audit report available yet"
            description="Run an SEO audit for this website to preview and export a full technical PDF report."
          />
        </div>
      ) : (
        <div className="card" style={{ padding: 28 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 20, borderBottom: '1px solid var(--border)', flexWrap: 'wrap', gap: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <Favicon url={activeSite?.url || ''} size={24} />
              <div>
                <span className="badge badge-cyan" style={{ marginBottom: 4 }}>Executive SEO Report Preview</span>
                <h2 style={{ fontSize: '1.35rem' }}>{activeSite?.name}</h2>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                  {activeSite?.url} · Audited on {ft(preview.audit.created_at)}
                </div>
              </div>
            </div>
            <ScoreRing score={preview.audit.overall_score} size={96} stroke={8} />
          </div>

          <div className="kpi-grid" style={{ marginTop: 20 }}>
            <div className="card-subtle">
              <div className="stat-label">Overall Score</div>
              <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--cyan)' }}>{preview.audit.overall_score != null ? `${preview.audit.overall_score}/100` : 'Not Auditable'}</div>
            </div>
            <div className="card-subtle">
              <div className="stat-label">Technical Checks</div>
              <div style={{ fontSize: '1.4rem', fontWeight: 800 }}>{(preview.audit.results || []).length}</div>
            </div>
            <div className="card-subtle">
              <div className="stat-label">Broken Links</div>
              <div style={{ fontSize: '1.4rem', fontWeight: 800, color: preview.links?.filter((x) => x.category === 'confirmed_broken' || x.category === 'server_error').length ? 'var(--danger-text)' : 'var(--success-text)' }}>
                {preview.links?.length ? preview.links.filter((x) => x.category === 'confirmed_broken' || x.category === 'server_error').length : '0'}
                <span style={{ fontSize: '0.74rem', fontWeight: 500, color: 'var(--text-muted)', marginLeft: 4 }}>
                  / {preview.links?.length || 0}
                </span>
              </div>
            </div>
            <div className="card-subtle">
              <div className="stat-label">PageSpeed (M / D)</div>
              <div style={{ fontSize: '1.15rem', fontWeight: 800 }}>
                {preview.perf?.available
                  ? `${preview.perf.mobile_score ?? 'N/A'} / ${preview.perf.desktop_score ?? 'N/A'}`
                  : 'N/A'}
              </div>
            </div>
          </div>

          <h4 style={{ fontSize: '0.95rem', marginBottom: 12 }}>Category Performance Summary</h4>
          <div className="grid-3" style={{ marginBottom: 22 }}>
            {Object.entries(preview.audit.category_scores || {}).map(([k, v]) => (
              <div key={k} className="card-subtle">
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6, fontSize: '0.82rem' }}>
                  <span style={{ fontWeight: 600, textTransform: 'capitalize' }}>{k}</span>
                  <b>{v ?? 'N/A'}{v != null ? '/100' : ''}</b>
                </div>
                <ProgressBar value={v ?? 0} />
              </div>
            ))}
          </div>

          {preview.improvement && (
            <div style={{ padding: 14, background: 'var(--primary-soft)', border: '1px solid var(--primary-border)', borderRadius: 'var(--radius-sm)', marginBottom: 22 }}>
              <b style={{ color: 'var(--cyan)', fontSize: '0.88rem' }}>
                Score Trajectory: {preview.improvement.previous}/100 → {preview.improvement.current}/100 ({preview.improvement.difference >= 0 ? '+' : ''}{preview.improvement.difference} pts)
              </b>
            </div>
          )}

          <h4 style={{ fontSize: '0.95rem', marginBottom: 10 }}>Prioritized Issues & Recommendations ({preview.issues.length})</h4>
          {preview.issues.length ? (
            <div className="table-wrap" style={{ marginBottom: 20 }}>
              <table>
                <thead>
                  <tr>
                    <th>Severity</th>
                    <th>Issue</th>
                    <th>Recommended Solution</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.issues.map((i, idx) => (
                    <tr key={idx}>
                      <td><StatusBadge value={i.severity} /></td>
                      <td><b>{i.title}</b></td>
                      <td>{i.recommendation}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p style={{ color: 'var(--text-muted)', fontSize: '0.86rem', marginBottom: 20 }}>No open issues recorded in this audit.</p>
          )}

          {preview.competitors.length > 0 && (
            <div>
              <h4 style={{ fontSize: '0.95rem', marginBottom: 10 }}>Tracked Competitors Snapshot</h4>
              <div className="grid-3" style={{ marginBottom: 0 }}>
                {preview.competitors.slice(0, 6).map((c) => (
                  <div key={c.id} className="card-subtle">
                    <b style={{ fontSize: '0.86rem' }}>{c.competitor_name}</b>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>{c.competitor_domain}</div>
                    <div style={{ marginTop: 6 }}>
                      <span className="badge badge-neutral">
                        {c.latest_score != null ? `SEO Score: ${c.latest_score}/100` : 'Not Audited'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
}

/* ==========================================================
   7. SETTINGS
   ========================================================== */
export function Settings() {
  const [p, setP] = useState(null);
  const [st, setSt] = useState(null);
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);

  const [err, setErr] = useState(false);

  useEffect(() => {
    call(api.get('/profile'))
      .then((x) => {
        setP(x);
        setName(x.name);
      })
      .catch((e) => {
        setErr(true);
        toast.error(e.message || 'Could not load profile');
      });
    call(api.get('/settings/status'))
      .then(setSt)
      .catch(() => {});
  }, []);

  if (err) return <div className="card"><EmptyState icon={ShieldCheck} title="Unable to load settings" description="Please refresh or try again in a moment." /></div>;
  if (!p) return <PageSkeleton cards={2} />;

  const initials = (p.name || p.email || 'U')
    .split(/\s+/)
    .map((s) => s[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  return (
    <>
      <div className="hero-banner">
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div className="avatar-circle" style={{ width: 52, height: 52, fontSize: '1.1rem' }}>
            {initials}
          </div>
          <div>
            <h2 style={{ fontSize: '1.2rem' }}>{p.name}</h2>
            <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>{p.email}</div>
          </div>
        </div>
        <span className="badge badge-cyan">{p.role === 'ADMIN' ? 'Admin' : 'Standard'} Workspace</span>
      </div>

      <div className="grid-2">
        <form
          className="card"
          onSubmit={async (e) => {
            e.preventDefault();
            setSaving(true);
            try {
              const x = await call(api.patch('/profile', { name }));
              setP(x);
              toast.success('Profile updated');
            } catch (x) {
              toast.error(x.message);
            }
            setSaving(false);
          }}
        >
          <div className="card-header">
            <div className="card-title">
              <User size={17} color="var(--cyan)" />
              <span>Account Profile</span>
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <label className="form-label">Email Address</label>
              <input disabled value={p.email || ''} style={{ width: '100%', opacity: 0.7 }} />
            </div>
            <div>
              <label className="form-label">Full Name</label>
              <input required value={name} onChange={(e) => setName(e.target.value)} style={{ width: '100%' }} />
            </div>
            <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
              Account created: {p.created_at ? new Date(p.created_at).toLocaleDateString() : 'Active'}
            </div>
            <div>
              <button type="submit" disabled={saving}>
                {saving ? 'Saving…' : 'Save Changes'}
              </button>
            </div>
          </div>
        </form>

        <div className="card">
          <div className="card-header">
            <div className="card-title">
              <ShieldCheck size={17} color="var(--cyan)" />
              <span>Platform Integrations & Environment</span>
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="card-subtle" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <b style={{ fontSize: '0.86rem' }}>Google Search Discovery (SerpAPI)</b>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>Powers automated organic competitor discovery</div>
              </div>
              <span className={`badge ${st?.serpapi_configured ? 'badge-success' : 'badge-warning'}`}>
                {st?.serpapi_configured ? 'Configured' : 'Not Configured'}
              </span>
            </div>

            <div className="card-subtle" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <b style={{ fontSize: '0.86rem' }}>Google PageSpeed Insights API</b>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>Powers Mobile & Desktop Lighthouse & CrUX telemetry</div>
              </div>
              <span className={`badge ${st?.pagespeed_configured ? 'badge-success' : 'badge-warning'}`}>
                {st?.pagespeed_configured ? 'Configured' : 'Public Quota'}
              </span>
            </div>

            <div className="card-subtle" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <b style={{ fontSize: '0.86rem' }}>Google Gemini AI</b>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>Powers Content Studio, AI Assistant, and Competitor Strategy</div>
              </div>
              <span className={`badge ${st?.gemini_configured ? 'badge-success' : 'badge-warning'}`}>
                {st?.gemini_configured ? 'Configured' : 'Not Configured'}
              </span>
            </div>

            <div className="card-subtle" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <b style={{ fontSize: '0.86rem' }}>Environment Mode</b>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>{st?.app || 'SEOVISTA'}</div>
              </div>
              <span className="badge badge-neutral">{st?.node_env || 'production'}</span>
            </div>

            <div className="card-subtle" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <b style={{ fontSize: '0.86rem' }}>Security & Persistence</b>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>PostgreSQL database with SSRF & JWT protection</div>
              </div>
              <span className="badge badge-cyan">Active</span>
            </div>

            <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
              API credentials (`SERPAPI_API_KEY`, `GEMINI_API_KEY`, `PAGESPEED_API_KEY`) remain isolated in the backend `.env` configuration and are never sent to the browser.
            </p>
          </div>
        </div>
      </div>
    </>
  );
}
