import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import {
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ResponsiveContainer
} from 'recharts';
import {
  Radar,
  Search,
  Plus,
  Play,
  History,
  Trash2,
  Sparkles,
  ExternalLink,
  CheckSquare,
  GitCompare,
  ShieldAlert,
  Lightbulb,
  AlertTriangle,
  Globe,
  X
} from 'lucide-react';
import api, { call } from '../services/api.js';
import {
  Favicon,
  StatusBadge,
  ScoreRing,
  ProgressBar,
  CopyButton,
  Modal,
  ConfirmDialog,
  PageSkeleton,
  EmptyState
} from '../components/ui.jsx';

export default function Competitors() {
  const [sites, setSites] = useState([]);
  const [sid, setSid] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [st, setSt] = useState(null);
  const [d, setD] = useState(null);
  const [keywords, setKeywords] = useState([]);
  const [busy, setBusy] = useState('');
  const [url, setUrl] = useState('');
  const [sel, setSel] = useState([]);
  const [cmp, setCmp] = useState(null);
  const [activeTab, setActiveTab] = useState('direct');
  const [inspectAudit, setInspectAudit] = useState(null);
  const [auditHistory, setAuditHistory] = useState(null);
  const [removeTarget, setRemoveTarget] = useState(null);

  useEffect(() => {
    Promise.all([call(api.get('/websites')), call(api.get('/competitors/status'))])
      .then(([w, status]) => {
        setSites(w);
        if (w[0]) setSid(w[0].id);
        setSt(status);
        setLoaded(true);
      })
      .catch((e) => {
        toast.error(e.message);
        setLoaded(true);
      });
  }, []);

  const load = () => {
    if (!sid) return Promise.resolve();
    return Promise.all([
      call(api.get(`/websites/${sid}/competitors`)).then(setD),
      call(api.get('/keywords', { params: { website_id: sid } })).then(setKeywords).catch(() => setKeywords([]))
    ]).catch((e) => toast.error(e.message));
  };

  useEffect(() => {
    setCmp(null);
    setSel([]);
    setInspectAudit(null);
    load();
  }, [sid]);

  const run = async (k, f, msg) => {
    setBusy(k);
    try {
      await f();
      if (msg) toast.success(msg);
      await load();
    } catch (e) {
      toast.error(e.message);
    }
    setBusy('');
  };

  const tog = (id) => {
    setSel((s) => {
      if (s.includes(id)) return s.filter((x) => x !== id);
      if (s.length >= 5) {
        toast.error('Select up to 5 competitors at a time');
        return s;
      }
      return [...s, id];
    });
  };

  const runCompetitorAudit = async (comp) => {
    setBusy('aud-' + comp.id);
    try {
      const res = await call(api.post(`/competitors/${comp.id}/audit`));
      setInspectAudit(res);
      toast.success(`Audit complete for ${comp.competitor_name}: ${res.audit.overall}/100`);
      await load();
    } catch (e) {
      toast.error(e.message);
    }
    setBusy('');
  };

  const loadCompetitorHistory = async (comp) => {
    try {
      const res = await call(api.get(`/competitors/${comp.id}/audits`));
      setAuditHistory(res);
    } catch (e) {
      toast.error(e.message);
    }
  };

  if (!loaded) return <PageSkeleton cards={4} />;

  const suggestions = d?.suggestions || [];
  const directComps = suggestions.filter((s) => (s.classification || '').toUpperCase().includes('DIRECT'));
  const indirectComps = suggestions.filter((s) => (s.classification || '').toUpperCase().includes('INDIRECT'));
  const otherSites = suggestions.filter((s) => {
    const c = (s.classification || '').toUpperCase();
    return !c.includes('DIRECT') && !c.includes('INDIRECT');
  });

  const saved = d?.saved || [];
  const activeSite = sites.find((s) => String(s.id) === String(sid));
  const bizProfile = suggestions.find((s) => s.business_profile)?.business_profile || null;

  const chartData = cmp
    ? [
      { name: `${cmp.own.name} (You)`, score: cmp.own.overall, isOwn: true },
      ...cmp.competitors.filter((c) => !c.unavailable).map((c) => ({ name: c.name, score: c.overall, isOwn: false }))
    ]
    : [];

  return (
    <>
      {/* Discovery Header & Controls */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <span style={{ fontWeight: 600, fontSize: '0.85rem', color: 'var(--text-muted)' }}>Target Website:</span>
            {sites.length ? (
              <select value={sid} onChange={(e) => setSid(e.target.value)} style={{ minWidth: 260 }}>
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.url})
                  </option>
                ))}
              </select>
            ) : (
              <span style={{ color: 'var(--text-muted)' }}>Add a website first</span>
            )}
          </div>

          <button
            disabled={!st?.discovery_configured || busy === 'disc' || !sid}
            onClick={() =>
              run('disc', async () => {
                const r = await call(api.post(`/websites/${sid}/competitors/discover`));
                toast.success(`Discovered ${r.found} search competitors & publications`);
              })
            }
          >
            <Radar size={15} />
            <span>{busy === 'disc' ? 'Discovering & Classifying…' : 'Discover Competitors'}</span>
          </button>
        </div>

        <div style={{ marginTop: 12, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span className={`badge ${st?.discovery_configured ? 'badge-success' : 'badge-warning'}`}>
            {st?.discovery_configured ? 'Engine Ready' : 'Not Configured'}
          </span>
          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{st?.message}</span>
        </div>

        {bizProfile && (
          <div className="card-subtle" style={{ marginTop: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
            <div>
              <div style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--cyan)' }}>
                Detected Target Profile
              </div>
              <div style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--text-strong)', marginTop: 2 }}>
                {bizProfile.business_name || activeSite?.name} · {bizProfile.industry || 'Industry'}
              </div>
              {bizProfile.target_audience && (
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 2 }}>
                  Audience: {bizProfile.target_audience} {bizProfile.location ? `· Market: ${bizProfile.location}` : ''}
                </div>
              )}
            </div>
            {Array.isArray(bizProfile.core_offerings) && bizProfile.core_offerings.length > 0 && (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {bizProfile.core_offerings.slice(0, 4).map((o, idx) => (
                  <span key={idx} className="badge badge-neutral">{o}</span>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Category KPI Strip */}
      <div className="kpi-grid">
        {[
          { label: 'Direct Competitors', count: directComps.length, tab: 'direct', color: 'var(--danger-text)', bg: 'var(--danger-bg)', icon: ShieldAlert },
          { label: 'Indirect Competitors', count: indirectComps.length, tab: 'indirect', color: 'var(--warning-text)', bg: 'var(--warning-bg)', icon: AlertTriangle },
          { label: 'Publications & Other', count: otherSites.length, tab: 'publications', color: 'var(--cyan)', bg: 'var(--cyan-soft)', icon: Globe },
          { label: 'Tracked Competitors', count: saved.length, tab: 'tracked', color: '#A5B4FC', bg: 'var(--primary-soft)', icon: CheckSquare }
        ].map((k) => {
          const KIcon = k.icon;
          return (
            <div
              key={k.tab}
              className="stat-card clickable-card"
              onClick={() => setActiveTab(k.tab)}
              style={{ borderColor: activeTab === k.tab ? 'var(--cyan)' : undefined }}
            >
              <div className="stat-top">
                <span className="stat-label">{k.label}</span>
                <div className="stat-icon" style={{ background: k.bg, color: k.color }}>
                  <KIcon size={16} />
                </div>
              </div>
              <div className="stat-value" style={{ color: k.color }}>{k.count}</div>
              <div className="stat-foot">Click to inspect category</div>
            </div>
          );
        })}
      </div>

      {/* Tabs */}
      <div className="tabs-bar">
        {[
          ['direct', `Direct (${directComps.length})`],
          ['indirect', `Indirect (${indirectComps.length})`],
          ['publications', `Publications & Other (${otherSites.length})`],
          ['tracked', `Tracked (${saved.length})`]
        ].map(([k, label]) => (
          <button
            key={k}
            type="button"
            className={`tab-btn ${activeTab === k ? 'active' : ''}`}
            onClick={() => setActiveTab(k)}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Discovery Tab Content */}
      {activeTab !== 'tracked' && (
        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">
                {activeTab === 'direct'
                  ? 'Direct Competitors'
                  : activeTab === 'indirect'
                    ? 'Indirect Competitors'
                    : 'Industry Publications, Blogs, Forums & Reviews'}
              </div>
              <div className="card-subtitle">
                {activeTab === 'direct'
                  ? 'Businesses offering similar products or services to the same audience.'
                  : activeTab === 'indirect'
                    ? 'Alternative or complementary providers targeting overlapping search intent.'
                    : 'Editorial and directory sites ranking in Google for your market queries.'}
              </div>
            </div>
          </div>

          {(() => {
            const list =
              activeTab === 'direct' ? directComps : activeTab === 'indirect' ? indirectComps : otherSites;
            if (!list.length) {
              return (
                <EmptyState
                  icon={Search}
                  title="No candidates in this category yet"
                  description='Click "Discover Competitors" above to scan Google organic results and classify candidates with Gemini AI.'
                />
              );
            }
            return list.map((x) => (
              <CompetitorCard
                key={x.id}
                item={x}
                busy={busy}
                onTrack={() => run('a' + x.id, () => call(api.post(`/discoveries/${x.id}/add`)), 'Added to tracked competitors')}
                onIgnore={() => run('i' + x.id, () => call(api.post(`/discoveries/${x.id}/ignore`)), 'Suggestion dismissed')}
              />
            ));
          })()}
        </div>
      )}

      {/* Tracked Competitors Tab */}
      {activeTab === 'tracked' && (
        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">Tracked Competitors ({saved.length})</div>
              <div className="card-subtitle">Select 1 to 5 competitors to benchmark technical SEO side-by-side against {activeSite?.name || 'your site'}.</div>
            </div>
            {saved.length > 0 && (
              <button
                disabled={!sel.length || busy === 'cmp'}
                onClick={() =>
                  run('cmp', async () =>
                    setCmp(await call(api.post(`/websites/${sid}/competitors/compare`, { competitor_ids: sel })))
                  )
                }
              >
                <GitCompare size={15} />
                <span>{busy === 'cmp' ? 'Comparing…' : `Compare Selected (${sel.length})`}</span>
              </button>
            )}
          </div>

          {/* Manual Add Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!url.trim()) return;
              run(
                'm',
                async () => {
                  await call(api.post(`/websites/${sid}/competitors`, { url: url.trim() }));
                  setUrl('');
                },
                'Competitor added to watchlist'
              );
            }}
            style={{ display: 'flex', gap: 10, marginBottom: 18, flexWrap: 'wrap' }}
          >
            <input
              required
              placeholder="Add competitor URL manually (e.g. https://rival.com)"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              style={{ flex: '1 1 280px' }}
            />
            <button type="submit" className="btn-secondary" disabled={busy === 'm' || !sid}>
              <Plus size={15} />
              <span>Add Manually</span>
            </button>
          </form>

          {!saved.length ? (
            <EmptyState
              icon={Globe}
              title="No tracked competitors yet"
              description="Track competitors from Discovery tabs or paste a competitor URL above."
            />
          ) : (
            <div>
              {saved.map((c) => {
                const isSelected = sel.includes(c.id);
                return (
                  <div key={c.id} className={`comp-item ${isSelected ? 'selected' : ''}`}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer', flex: '1 1 260px' }}>
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => tog(c.id)}
                          style={{ width: 16, height: 16, accentColor: 'var(--primary)' }}
                        />
                        <Favicon url={c.competitor_url || c.competitor_domain} size={18} />
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <b style={{ fontSize: '0.94rem', color: 'var(--text-strong)' }}>{c.competitor_name}</b>
                            <a
                              href={c.competitor_url}
                              target="_blank"
                              rel="noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              style={{ fontSize: '0.8rem', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 3 }}
                            >
                              {c.competitor_domain}
                              <ExternalLink size={11} />
                            </a>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
                            <span className="badge badge-neutral">{c.classification || 'DIRECT COMPETITOR'}</span>
                            <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                              Source: {c.added_source}
                            </span>
                            {c.latest_score != null && (
                              <span className="badge badge-success">Score: {c.latest_score}/100</span>
                            )}
                          </div>
                        </div>
                      </label>

                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="btn-secondary btn-sm"
                          disabled={busy === 'aud-' + c.id}
                          onClick={() => runCompetitorAudit(c)}
                        >
                          <Play size={13} />
                          <span>{busy === 'aud-' + c.id ? 'Auditing…' : 'Run Audit'}</span>
                        </button>
                        <button
                          type="button"
                          className="btn-secondary btn-sm"
                          onClick={() => loadCompetitorHistory(c)}
                        >
                          <History size={13} />
                          <span>History</span>
                        </button>
                        <button
                          type="button"
                          className="btn-danger btn-sm"
                          onClick={() => setRemoveTarget(c)}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* MULTI-COMPETITOR COMPARISON DASHBOARD */}
      {cmp && (
        <div className="card" style={{ borderColor: 'var(--primary-border)' }}>
          <div className="card-header">
            <div>
              <div className="card-title">
                <GitCompare size={18} color="var(--primary)" />
                <span>SEO Benchmark Comparison</span>
              </div>
              <div className="card-subtitle">
                Your site ({cmp.own.name}) vs {cmp.competitors.length} tracked competitor(s).
              </div>
            </div>
            <button type="button" className="btn-secondary btn-sm" onClick={() => setCmp(null)}>
              <X size={14} />
              <span>Close Comparison</span>
            </button>
          </div>

          {/* Score Comparison Chart */}
          <div style={{ height: 260, marginBottom: 22 }}>
            <ResponsiveContainer>
              <BarChart data={chartData} margin={{ top: 10, right: 16, left: -10, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#101A2C',
                    borderRadius: 10,
                    border: '1px solid rgba(148, 163, 184, 0.25)',
                    color: '#F8FAFC',
                    boxShadow: '0 10px 24px rgba(2, 6, 23, 0.45)'
                  }}
                />
                <Bar dataKey="score" radius={[6, 6, 0, 0]} maxBarSize={64}>
                  {chartData.map((entry, idx) => (
                    <Cell key={idx} fill={entry.isOwn ? '#22D3EE' : '#6957E8'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Technical Benchmark Table */}
          <div className="table-wrap" style={{ marginBottom: 20 }}>
            <table>
              <thead>
                <tr>
                  <th>Technical SEO Factor</th>
                  <th style={{ background: 'var(--cyan-soft)', color: 'var(--cyan)' }}>
                    ★ Your Site ({cmp.own.name})
                  </th>
                  {cmp.competitors.map((c) => (
                    <th key={c.id}>{c.name}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td><b>Overall SEO Score</b></td>
                  <td style={{ background: 'rgba(34, 211, 238, 0.06)' }}>
                    <b className="tabular-nums" style={{ color: 'var(--cyan)', fontSize: '0.95rem' }}>{cmp.own.overall}/100</b>
                  </td>
                  {cmp.competitors.map((c) => (
                    <td key={c.id}>
                      {c.unavailable ? <span className="badge badge-neutral">Unavailable</span> : <b className="tabular-nums">{c.overall}/100</b>}
                    </td>
                  ))}
                </tr>
                {cmp.table.map((r) => (
                  <tr key={r.id}>
                    <td><b>{r.label}</b></td>
                    <td style={{ background: 'rgba(34, 211, 238, 0.06)', fontWeight: 600 }}>
                      <StatusBadge value={r.own} />
                    </td>
                    {r.competitors.map((v, i) => (
                      <td key={i}>
                        <StatusBadge value={v} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Keyword Overlap Comparison (when tracked keywords exist) */}
          {keywords.length > 0 && (
            <div style={{ marginBottom: 20, padding: 16, background: 'var(--bg)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border)' }}>
              <h4 style={{ fontSize: '0.9rem', marginBottom: 8 }}>Tracked Keyword Visibility Check</h4>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Tracked Keyword</th>
                      <th>{cmp.own.name} (Title / H1)</th>
                      {cmp.competitors.filter((c) => !c.unavailable).map((c) => (
                        <th key={c.id}>{c.name}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {keywords.slice(0, 8).map((kw) => {
                      const needle = kw.keyword.toLowerCase();
                      const hasKw = (ctx) => {
                        const hay = `${ctx?.title || ''} ${(ctx?.h1_list || []).join(' ')}`.toLowerCase();
                        return hay.includes(needle);
                      };
                      return (
                        <tr key={kw.id}>
                          <td><b>{kw.keyword}</b></td>
                          <td>
                            <span className={`badge ${hasKw(cmp.own.page_context) ? 'badge-success' : 'badge-neutral'}`}>
                              {hasKw(cmp.own.page_context) ? 'Present' : 'Missing'}
                            </span>
                          </td>
                          {cmp.competitors.filter((c) => !c.unavailable).map((c) => (
                            <td key={c.id}>
                              <span className={`badge ${hasKw(c.page_context) ? 'badge-success' : 'badge-neutral'}`}>
                                {hasKw(c.page_context) ? 'Present' : 'Missing'}
                              </span>
                            </td>
                          ))}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Strengths & Weaknesses Rule-Based Insights */}
          <div style={{ padding: 16, background: 'var(--bg)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border)', marginBottom: 18 }}>
            <h4 style={{ fontSize: '0.9rem', marginBottom: 8 }}>Strengths & Weaknesses Summary</h4>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: '0.84rem', display: 'flex', flexDirection: 'column', gap: 4 }}>
              {cmp.insights.map((t, i) => (
                <li key={i}>{t}</li>
              ))}
            </ul>
            <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 8 }}>{cmp.note}</p>
          </div>

          {/* Gemini AI Strategy */}
          {cmp.ai_strategy && (
            <div style={{ borderTop: '1px solid var(--border)', paddingTop: 18 }}>
              <div className="card-header">
                <div className="card-title" style={{ color: 'var(--primary)' }}>
                  <Sparkles size={18} />
                  <span>AI Prioritized Competitive SEO Strategy</span>
                </div>
                <span className="badge badge-primary">Gemini AI</span>
              </div>

              <p style={{ fontSize: '0.88rem', marginBottom: 12 }}>
                <b>Executive Summary:</b> {cmp.ai_strategy.executive_summary}
              </p>

              {cmp.ai_strategy.top_competitor_to_benchmark && (
                <div style={{ background: 'var(--primary-soft)', borderLeft: '3px solid var(--primary)', padding: '12px 14px', borderRadius: 'var(--radius-xs)', marginBottom: 14 }}>
                  <b style={{ color: 'var(--primary)' }}>
                    Benchmark Target: {cmp.ai_strategy.top_competitor_to_benchmark.name} ({cmp.ai_strategy.top_competitor_to_benchmark.score}/100)
                  </b>
                  <p style={{ fontSize: '0.83rem', marginTop: 4 }}>{cmp.ai_strategy.top_competitor_to_benchmark.why_benchmark_against}</p>
                </div>
              )}

              {[
                { list: cmp.ai_strategy.high_priority, label: 'High Priority Actions', icon: ShieldAlert, cls: 'danger' },
                { list: cmp.ai_strategy.medium_priority, label: 'Medium Priority Actions', icon: AlertTriangle, cls: 'warning' },
                { list: cmp.ai_strategy.low_priority, label: 'Low Priority Opportunities', icon: Lightbulb, cls: 'success' }
              ].map(
                (group) =>
                  group.list?.length > 0 && (
                    <div key={group.label} style={{ marginTop: 14 }}>
                      <h4 style={{ fontSize: '0.88rem', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                        <group.icon size={15} color={`var(--${group.cls})`} />
                        <span>{group.label}</span>
                      </h4>
                      {group.list.map((p, idx) => (
                        <StrategyItem key={idx} item={p} />
                      ))}
                    </div>
                  )
              )}
            </div>
          )}
        </div>
      )}

      {/* Competitor Audit Detail Modal */}
      <Modal
        open={!!inspectAudit}
        onClose={() => setInspectAudit(null)}
        title={`Competitor SEO Audit: ${inspectAudit?.name || ''}`}
        subtitle={inspectAudit?.domain}
        size="lg"
      >
        {inspectAudit && (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 20, marginBottom: 18 }}>
              <ScoreRing score={inspectAudit.audit.overall} size={92} stroke={8} />
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {Object.entries(inspectAudit.audit.categories).map(([k, v]) => (
                  <div key={k} style={{ padding: '6px 12px', background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 'var(--radius-xs)', fontSize: '0.8rem' }}>
                    <span style={{ color: 'var(--text-muted)', textTransform: 'capitalize' }}>{k}: </span>
                    <b>{v ?? 'n/a'}</b>
                  </div>
                ))}
              </div>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>SEO Check</th>
                    <th>Status</th>
                    <th>Measured Observation</th>
                  </tr>
                </thead>
                <tbody>
                  {inspectAudit.audit.checks.map((c) => (
                    <tr key={c.id}>
                      <td><b style={{ textTransform: 'uppercase', fontSize: '0.8rem' }}>{c.id}</b></td>
                      <td><StatusBadge value={c.status} /></td>
                      <td>{c.detail || 'Checked'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>

      {/* Competitor Audit History Modal */}
      <Modal
        open={!!auditHistory}
        onClose={() => setAuditHistory(null)}
        title={`Audit History: ${auditHistory?.competitor?.competitor_name || ''}`}
        subtitle={auditHistory?.competitor?.competitor_domain}
        size="lg"
      >
        {auditHistory && (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Audited On</th>
                  <th>Overall Score</th>
                  <th>Category Breakdown</th>
                </tr>
              </thead>
              <tbody>
                {auditHistory.audits.map((a) => (
                  <tr key={a.id}>
                    <td>{new Date(a.created_at).toLocaleString()}</td>
                    <td><b className="tabular-nums">{a.overall_score}/100</b></td>
                    <td>
                      <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                        {Object.entries(a.category_scores || {}).map(([k, v]) => `${k}: ${v ?? 'n/a'}`).join(' · ')}
                      </span>
                    </td>
                  </tr>
                ))}
                {!auditHistory.audits.length && (
                  <tr>
                    <td colSpan="3" style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                      No historical audits recorded for this competitor yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </Modal>

      {/* Remove Confirmation Dialog */}
      <ConfirmDialog
        open={!!removeTarget}
        onClose={() => setRemoveTarget(null)}
        confirmText="Remove Competitor"
        title="Remove Tracked Competitor"
        message={`Remove "${removeTarget?.competitor_name}" from your tracked competitors watchlist?`}
        onConfirm={async () => {
          await run('r', () => call(api.delete('/competitors/' + removeTarget.id)), 'Competitor removed');
          setRemoveTarget(null);
        }}
      />
    </>
  );
}

function CompetitorCard({ item, busy, onTrack, onIgnore }) {
  const clsMap = {
    'DIRECT COMPETITOR': 'badge-danger',
    'INDIRECT COMPETITOR': 'badge-warning',
    'INDUSTRY PUBLICATION': 'badge-primary',
    'BLOG / FORUM': 'badge-neutral',
    'REVIEW PLATFORM': 'badge-info',
    'NON-COMPETITOR': 'badge-neutral'
  };
  const relPct = Math.round((item.relevance_score || 0) * 100);

  return (
    <div className="comp-item">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Favicon url={item.discovered_url || item.discovered_domain} size={20} />
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <b style={{ fontSize: '0.98rem', color: 'var(--text-strong)' }}>{item.competitor_name}</b>
              <a
                href={item.discovered_url}
                target="_blank"
                rel="noreferrer"
                style={{ fontSize: '0.8rem', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 3 }}
              >
                {item.discovered_domain}
                <ExternalLink size={11} />
              </a>
              {item.industry && <span className="badge badge-neutral">{item.industry}</span>}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className={`badge ${clsMap[item.classification] || 'badge-neutral'}`}>
            {item.classification}
          </span>
          <div style={{ width: 110 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 600, marginBottom: 3 }}>
              <span>Relevance</span>
              <span>{relPct}%</span>
            </div>
            <ProgressBar value={relPct} />
          </div>
        </div>
      </div>

      <p style={{ fontSize: '0.85rem', marginTop: 10 }}>
        <b>Business Profile:</b> {item.relevance_reason}
      </p>

      {item.seo_strategy && (
        <p style={{ fontSize: '0.82rem', color: 'var(--info-text)', marginTop: 5 }}>
          <b>SEO Strategy:</b> {item.seo_strategy}
        </p>
      )}

      {item.recommendations?.takeaway && (
        <p style={{ fontSize: '0.82rem', color: 'var(--success-text)', marginTop: 5 }}>
          <b>Actionable Takeaway:</b> {item.recommendations.takeaway}
        </p>
      )}

      <div style={{ marginTop: 12, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <button
          type="button"
          className="btn-sm"
          disabled={busy === 'a' + item.id}
          onClick={onTrack}
        >
          <CheckSquare size={13} />
          <span>Track Competitor</span>
        </button>
        <button
          type="button"
          className="btn-secondary btn-sm"
          disabled={busy === 'i' + item.id}
          onClick={onIgnore}
        >
          Ignore
        </button>
        <span style={{ fontSize: '0.74rem', color: 'var(--text-subtle)', marginLeft: 'auto' }}>
          via {item.discovery_source}
        </span>
      </div>
    </div>
  );
}

function StrategyItem({ item }) {
  return (
    <div
      style={{
        background: 'var(--bg)',
        border: '1px solid var(--border)',
        borderRadius: 'var(--radius-sm)',
        padding: '13px 15px',
        marginBottom: 10
      }}
    >
      <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-strong)' }}>{item.identified_problem}</div>
      <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: 4 }}>
        <b>Evidence:</b> {item.supporting_evidence} · <b>Competitor Advantage:</b> {item.competitor_comparison}
      </div>
      <div style={{ fontSize: '0.84rem', color: 'var(--primary)', marginTop: 5, fontWeight: 500 }}>
        <b>Recommended Action:</b> {item.recommended_correction}
      </div>
      {item.suggested_content && (
        <div
          style={{
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            borderLeft: '3px solid var(--primary)',
            padding: '8px 12px',
            borderRadius: 'var(--radius-xs)',
            marginTop: 8,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10
          }}
        >
          <code style={{ fontSize: '0.8rem', overflowX: 'auto' }}>{item.suggested_content}</code>
          <CopyButton text={item.suggested_content} label="Copy" toastLabel="Snippet" />
        </div>
      )}
      <div style={{ fontSize: '0.77rem', color: 'var(--success-text)', fontWeight: 600, marginTop: 6 }}>
        Expected SEO Benefit: {item.expected_seo_benefit}
      </div>
    </div>
  );
}
