import React, { Suspense, lazy, useEffect, useState } from 'react';
import {
  Routes,
  Route,
  NavLink,
  Navigate,
  useNavigate,
  useLocation
} from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  RadarChart,
  Radar,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer
} from 'recharts';
import {
  LayoutDashboard,
  Globe,
  SearchCheck,
  Users,
  KeyRound,
  Unlink,
  History as HistoryIcon,
  TrendingUp,
  AlertTriangle,
  Sparkles,
  FileBarChart2,
  Settings as SettingsIcon,
  Bell,
  Search,
  LogOut,
  User,
  Menu,
  ChevronDown,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Play,
  ArrowUpRight,
  ArrowDownRight,
  CheckCircle2,
  Zap,
  Sun,
  Moon,
  Gauge,
  Activity
} from 'lucide-react';
import api, { call } from './services/api.js';
import ChatWidget from './components/ChatWidget.jsx';
import { StatusBadge, ProgressBar, Modal, PageSkeleton, EmptyState, Favicon } from './components/ui.jsx';

const AuthPage = lazy(() => import('./pages/AuthPage.jsx'));
const Competitors = lazy(() => import('./pages/Competitors.jsx'));
const Assistant = lazy(() => import('./pages/Assistant.jsx'));
const Performance = lazy(() => import('./pages/Performance.jsx'));
const Monitoring = lazy(() => import('./pages/Monitoring.jsx'));
const Websites = lazy(() => import('./pages/Sites.jsx').then((m) => ({ default: m.Websites })));
const Audit = lazy(() => import('./pages/Sites.jsx').then((m) => ({ default: m.Audit })));
const BrokenLinks = lazy(() => import('./pages/More.jsx').then((m) => ({ default: m.BrokenLinks })));
const Keywords = lazy(() => import('./pages/More.jsx').then((m) => ({ default: m.Keywords })));
const Issues = lazy(() => import('./pages/More.jsx').then((m) => ({ default: m.Issues })));
const History = lazy(() => import('./pages/More.jsx').then((m) => ({ default: m.History })));
const Improvement = lazy(() => import('./pages/More.jsx').then((m) => ({ default: m.Improvement })));
const Reports = lazy(() => import('./pages/More.jsx').then((m) => ({ default: m.Reports })));
const Settings = lazy(() => import('./pages/More.jsx').then((m) => ({ default: m.Settings })));

const NAV_GROUPS = [
  {
    label: 'Overview',
    items: [
      { path: '/', title: 'Overview', icon: LayoutDashboard },
      { path: '/websites', title: 'Websites', icon: Globe }
    ]
  },
  {
    label: 'SEO Optimization',
    items: [
      { path: '/audit', title: 'SEO Analysis', icon: SearchCheck },
      { path: '/performance', title: 'Performance Analysis', icon: Gauge },
      { path: '/issues', title: 'Issue Management', icon: AlertTriangle },
      { path: '/links', title: 'Broken Link Checker', icon: Unlink },
      { path: '/monitoring', title: 'SEO Monitoring', icon: Activity }
    ]
  },
  {
    label: 'Intelligence',
    items: [
      { path: '/competitors', title: 'Competitor Analysis', icon: Users },
      { path: '/keywords', title: 'Keyword Research', icon: KeyRound }
    ]
  },
  {
    label: 'Analytics & AI',
    items: [
      { path: '/history', title: 'Analysis History', icon: HistoryIcon },
      { path: '/improvement', title: 'Score Progress', icon: TrendingUp },
      { path: '/assistant', title: 'AI SEO Assistant', icon: Sparkles },
      { path: '/reports', title: 'PDF Reports', icon: FileBarChart2 }
    ]
  },
  {
    label: 'System',
    items: [{ path: '/settings', title: 'Settings', icon: SettingsIcon }]
  }
];

const ALL_NAV = NAV_GROUPS.flatMap((g) => g.items);

const CHART_TOOLTIP_STYLE = {
  backgroundColor: '#101A2C',
  border: '1px solid rgba(148, 163, 184, 0.25)',
  borderRadius: 10,
  color: '#F8FAFC',
  fontSize: '0.82rem',
  boxShadow: '0 10px 24px rgba(2, 6, 23, 0.45)'
};

/* ==========================================================
   DASHBOARD PAGE
   ========================================================== */
function Dashboard({ user, websites, reloadWebsites }) {
  const nav = useNavigate();
  const [d, setD] = useState(null);
  const [o, setO] = useState(null);
  const [issues, setIssues] = useState([]);
  const [competitorBars, setCompetitorBars] = useState([]);
  const [competitorEvents, setCompetitorEvents] = useState([]);
  const [dateRange, setDateRange] = useState('all'); // all | 30 | 7
  const [issueModal, setIssueModal] = useState(null);
  const [quickOpen, setQuickOpen] = useState(false);
  const [quickSid, setQuickSid] = useState('');
  const [auditing, setAuditing] = useState(false);

  const loadDashboard = () => {
    Promise.all([
      call(api.get('/dashboard')),
      call(api.get('/dashboard/overview')),
      call(api.get('/issues')).catch(() => [])
    ])
      .then(([a, b, iss]) => {
        setD(a);
        setO(b);
        setIssues(iss);
      })
      .catch((e) => toast.error(e.message));
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  // Load real tracked competitors & suggestions across user's websites for Comparison & Activity
  useEffect(() => {
    if (!websites.length) {
      setCompetitorBars([]);
      setCompetitorEvents([]);
      return;
    }
    if (!quickSid) setQuickSid(websites[0].id);

    Promise.all(
      websites.slice(0, 5).map((w) =>
        call(api.get(`/websites/${w.id}/competitors`))
          .then((res) => ({ site: w, ...res }))
          .catch(() => null)
      )
    ).then((results) => {
      const bars = [];
      const events = [];
      const seenDomains = new Set();

      results.filter(Boolean).forEach((entry) => {
        (entry.saved || []).forEach((c) => {
          if (c.latest_score != null && !seenDomains.has(c.competitor_domain)) {
            seenDomains.add(c.competitor_domain);
            bars.push({
              name: c.competitor_name || c.competitor_domain,
              score: c.latest_score,
              isOwn: false
            });
          }
          events.push({
            id: `comp-${c.id}`,
            type: 'competitor',
            title: `Tracked competitor ${c.competitor_name || c.competitor_domain}`,
            sub: `${entry.site.name} · ${c.classification || 'Competitor'}`,
            date: c.last_audited_at || c.created_at,
            badge: c.latest_score != null ? `${c.latest_score}/100` : 'Tracked',
            badgeCls: c.latest_score != null ? 'badge-cyan' : 'badge-neutral'
          });
        });

        if (entry.last_discovery) {
          events.push({
            id: `disc-${entry.site.id}`,
            type: 'discovery',
            title: `Competitor discovery updated for ${entry.site.name}`,
            sub: `${(entry.suggestions || []).length} candidate(s) analyzed`,
            date: entry.last_discovery,
            badge: 'Discovery',
            badgeCls: 'badge-primary'
          });
        }
      });

      setCompetitorBars(bars);
      setCompetitorEvents(events);
    });
  }, [websites]);

  if (!d || !o) return <PageSkeleton cards={4} />;

  // Compute Category Overview (Technical, On-page, Content, Image Optimization)
  const catBuckets = {};
  o.latest_by_site.forEach((s) =>
    Object.entries(s.category_scores || {}).forEach(([k, v]) => {
      if (v != null) (catBuckets[k] = catBuckets[k] || []).push(v);
    })
  );
  const avgCat = (key) => {
    const arr = catBuckets[key];
    return arr?.length ? Math.round(arr.reduce((x, y) => x + y, 0) / arr.length) : 0;
  };
  const onPageMerged = [...(catBuckets.metadata || []), ...(catBuckets.headings || [])];
  const onPageScore = onPageMerged.length
    ? Math.round(onPageMerged.reduce((x, y) => x + y, 0) / onPageMerged.length)
    : 0;

  const overviewCats = [
    { name: 'Technical SEO', short: 'Technical', score: avgCat('technical'), desc: 'HTTPS, canonicals & crawlability' },
    { name: 'On-Page SEO', short: 'On-Page', score: onPageScore, desc: 'Titles, meta tags & headings' },
    { name: 'Content SEO', short: 'Content', score: avgCat('content'), desc: 'Word count & topical completeness' },
    { name: 'Image Optimization', short: 'Images', score: avgCat('images'), desc: 'Alt attributes across images' }
  ];

  const radarData = [
    ...overviewCats.map((c) => ({ metric: c.short, score: c.score })),
    { metric: 'Links', score: avgCat('links') }
  ];

  // Date filter for SEO Performance trend
  const now = Date.now();
  const filteredTrend = o.trend.filter((t) => {
    if (dateRange === 'all') return true;
    const days = Number(dateRange);
    return now - new Date(t.created_at).getTime() <= days * 86400000;
  });

  const trendDelta =
    filteredTrend.length >= 2
      ? filteredTrend[filteredTrend.length - 1].overall_score - filteredTrend[0].overall_score
      : null;

  // Website Comparison (user sites in cyan + audited tracked competitors in purple)
  const comparisonBars = [
    ...o.latest_by_site.map((s) => ({
      name: s.name,
      score: s.overall_score,
      isOwn: true
    })),
    ...competitorBars
  ].slice(0, 8);

  const SEV_COLORS = {
    critical: '#EF4444',
    high: '#F59E0B',
    medium: '#3B82F6',
    low: '#64748B'
  };

  // Merge recent audits + website updates + competitor discovery activities
  const activityFeed = [
    ...o.recent_audits.map((a) => ({
      id: `aud-${a.id}`,
      title: `SEO audit completed for ${a.name}`,
      sub: a.url,
      date: a.created_at,
      badge: `${a.overall_score}/100`,
      badgeCls: a.overall_score >= 80 ? 'badge-success' : a.overall_score >= 50 ? 'badge-warning' : 'badge-danger'
    })),
    ...websites.slice(0, 4).map((w) => ({
      id: `site-${w.id}`,
      title: `Website registered: ${w.name}`,
      sub: w.url,
      date: w.updated_at || w.created_at,
      badge: 'Property',
      badgeCls: 'badge-info'
    })),
    ...competitorEvents
  ]
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .slice(0, 6);

  const runQuickAudit = async () => {
    if (!quickSid) return;
    setAuditing(true);
    try {
      const res = await call(api.post(`/websites/${quickSid}/audit`));
      toast.success(`Audit complete: ${res.audit.overall_score}/100`);
      setQuickOpen(false);
      reloadWebsites();
      loadDashboard();
      nav(`/audit?site=${quickSid}`);
    } catch (e) {
      toast.error(e.message);
    }
    setAuditing(false);
  };

  return (
    <>
      {/* Welcome Banner */}
      <div className="hero-banner">
        <div>
          <h1>Welcome back, {user?.name || 'there'}</h1>
          <p>
            Track real-time SEO health scores, resolve prioritized technical issues, and benchmark search competitors.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" className="btn-secondary" onClick={() => nav('/websites')}>
            <Plus size={15} />
            <span>Add Website</span>
          </button>
          <button
            type="button"
            onClick={() => (websites.length ? setQuickOpen(true) : nav('/websites'))}
          >
            <Play size={14} />
            <span>Quick Audit</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="kpi-grid">
        {[
          {
            label: 'Overall SEO Score',
            value: d.avg_score != null ? `${d.avg_score}` : '–',
            unit: d.avg_score != null ? '/100' : '',
            trend: trendDelta,
            foot: `${d.audits} total audits`,
            path: '/improvement',
            icon: TrendingUp,
            iconBg: 'var(--cyan-soft)',
            iconColor: 'var(--cyan)'
          },
          {
            label: 'Total Websites',
            value: d.websites,
            unit: '',
            trend: null,
            foot: `${o.latest_by_site.length} audited properties`,
            path: '/websites',
            icon: Globe,
            iconBg: 'var(--blue-soft)',
            iconColor: 'var(--blue)'
          },
          {
            label: 'Total SEO Issues',
            value: d.issues,
            unit: '',
            trend: null,
            foot: `${d.resolved} marked resolved`,
            path: '/issues',
            icon: AlertTriangle,
            iconBg: 'var(--warning-bg)',
            iconColor: 'var(--warning)'
          },
          {
            label: 'Competitors Tracked',
            value: o.saved_competitors,
            unit: '',
            trend: null,
            foot: 'Benchmark watchlist',
            path: '/competitors',
            icon: Users,
            iconBg: 'var(--primary-soft)',
            iconColor: '#A5B4FC'
          }
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="stat-card clickable-card"
            onClick={() => nav(kpi.path)}
          >
            <div className="stat-top">
              <span className="stat-label">{kpi.label}</span>
              <div className="stat-icon" style={{ background: kpi.iconBg, color: kpi.iconColor }}>
                <kpi.icon size={17} />
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
              <span className="stat-value">
                {kpi.value}
                {kpi.unit && <span style={{ fontSize: '0.95rem', color: 'var(--text-muted)', fontWeight: 600 }}>{kpi.unit}</span>}
              </span>
              {kpi.trend != null && (
                <span
                  className={`badge ${kpi.trend >= 0 ? 'badge-success' : 'badge-danger'}`}
                  style={{ marginLeft: 'auto' }}
                >
                  {kpi.trend >= 0 ? <ArrowUpRight size={11} /> : <ArrowDownRight size={11} />}
                  {kpi.trend >= 0 ? `+${kpi.trend}` : kpi.trend}
                </span>
              )}
            </div>
            <div className="stat-foot">
              <span>{kpi.foot}</span>
              <ArrowUpRight size={14} color="var(--text-subtle)" />
            </div>
          </div>
        ))}
      </div>

      {d.websites === 0 ? (
        <div className="card">
          <EmptyState
            icon={Globe}
            title="Add your first website to begin"
            description="Register a domain to unlock live SEO audits, Gemini AI content optimization, and Google competitor intelligence."
            action={
              <button onClick={() => nav('/websites')}>
                <Plus size={15} />
                <span>Add Your First Website</span>
              </button>
            }
          />
        </div>
      ) : (
        <>
          {/* Row 1: A. SEO Performance (Line/Area) + B. SEO Overview (Radar + Progress Bars) */}
          <div className="dash-analytics-top">
            <div className="card" style={{ marginBottom: 0 }}>
              <div className="card-header">
                <div>
                  <div className="card-title">SEO Performance</div>
                  <div className="card-subtitle">
                    Historical SEO score trajectory
                    {trendDelta != null && (
                      <span className={`badge ${trendDelta >= 0 ? 'badge-success' : 'badge-danger'}`} style={{ marginLeft: 8 }}>
                        {trendDelta >= 0 ? `+${trendDelta}` : trendDelta} pts
                      </span>
                    )}
                  </div>
                </div>
                <div className="tabs-bar" style={{ marginBottom: 0 }}>
                  {[
                    ['all', 'All'],
                    ['30', '30d'],
                    ['7', '7d']
                  ].map(([k, lbl]) => (
                    <button
                      key={k}
                      type="button"
                      className={`tab-btn ${dateRange === k ? 'active' : ''}`}
                      style={{ padding: '4px 10px', fontSize: '0.75rem' }}
                      onClick={() => setDateRange(k)}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              {filteredTrend.filter((t) => t.overall_score != null).length ? (
                <div style={{ height: 270 }}>
                  <ResponsiveContainer>
                    <AreaChart
                      data={filteredTrend
                        .filter((t) => t.overall_score != null)
                        .map((t) => ({
                          date: new Date(t.created_at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }),
                          score: t.overall_score,
                          site: t.name
                        }))}
                    >
                      <defs>
                        <linearGradient id="cyanArea" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#22D3EE" stopOpacity={0.28} />
                          <stop offset="95%" stopColor="#22D3EE" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                      <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                      <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                      <Area
                        type="monotone"
                        dataKey="score"
                        stroke="#22D3EE"
                        strokeWidth={2.5}
                        dot={{ r: 3.5, fill: '#22D3EE', strokeWidth: 0 }}
                        activeDot={{ r: 5, fill: '#6957E8', stroke: '#22D3EE', strokeWidth: 2 }}
                        fill="url(#cyanArea)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <EmptyState
                  icon={TrendingUp}
                  title="No audits in selected period"
                  description="Run a new audit or switch to All dates to inspect score trends."
                />
              )}
            </div>

            {/* B. SEO Overview (Cyan Radar + Category Bars) */}
            <div className="card" style={{ marginBottom: 0 }}>
              <div className="card-header" style={{ marginBottom: 10 }}>
                <div>
                  <div className="card-title">SEO Overview</div>
                  <div className="card-subtitle">Category breakdown across latest site audits</div>
                </div>
                <button type="button" className="btn-secondary btn-sm" onClick={() => nav('/audit')}>
                  Details
                </button>
              </div>

              <div style={{ height: 175 }}>
                <ResponsiveContainer>
                  <RadarChart data={radarData} outerRadius="72%">
                    <PolarGrid stroke="rgba(148, 163, 184, 0.2)" />
                    <PolarAngleAxis dataKey="metric" tick={{ fontSize: 11, fill: '#94A3B8' }} />
                    <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                    <Radar
                      dataKey="score"
                      stroke="#22D3EE"
                      fill="#22D3EE"
                      fillOpacity={0.22}
                      strokeWidth={2}
                    />
                    <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                  </RadarChart>
                </ResponsiveContainer>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 4 }}>
                {overviewCats.map((c) => (
                  <div key={c.name}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', marginBottom: 4 }}>
                      <span style={{ fontWeight: 600, color: 'var(--text)' }}>{c.name}</span>
                      <span className="tabular-nums" style={{ fontWeight: 700, color: 'var(--cyan)' }}>
                        {c.score}/100
                      </span>
                    </div>
                    <ProgressBar value={c.score} />
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Row 2: C. Website SEO Comparison + D. Issues by Severity Donut */}
          <div className="grid-2">
            <div className="card" style={{ marginBottom: 0 }}>
              <div className="card-header">
                <div>
                  <div className="card-title">Website SEO Comparison</div>
                  <div className="card-subtitle">
                    Your properties (<span style={{ color: 'var(--cyan)' }}>cyan</span>) vs audited competitors (<span style={{ color: '#A5B4FC' }}>purple</span>)
                  </div>
                </div>
                <button type="button" className="btn-secondary btn-sm" onClick={() => nav('/competitors')}>
                  Compare
                </button>
              </div>

              {comparisonBars.length ? (
                <div style={{ height: 235 }}>
                  <ResponsiveContainer>
                    <BarChart data={comparisonBars} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                      <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                      <Bar dataKey="score" radius={[6, 6, 0, 0]} maxBarSize={44}>
                        {comparisonBars.map((entry, idx) => (
                          <Cell key={idx} fill={entry.isOwn ? '#22D3EE' : '#6957E8'} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <EmptyState
                  icon={Users}
                  title="No site comparison scores yet"
                  description="Run an SEO audit on your website or tracked competitors to populate comparison charts."
                />
              )}
            </div>

            <div className="card" style={{ marginBottom: 0 }}>
              <div className="card-header">
                <div>
                  <div className="card-title">Issues by Severity</div>
                  <div className="card-subtitle">Breakdown across critical, high, medium, and low checks</div>
                </div>
                <button type="button" className="btn-secondary btn-sm" onClick={() => nav('/issues')}>
                  Manage
                </button>
              </div>

              {o.severity.length ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
                  <div style={{ width: '56%', minWidth: 190, height: 225, position: 'relative' }}>
                    <ResponsiveContainer>
                      <PieChart>
                        <Pie
                          data={o.severity}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={56}
                          outerRadius={84}
                          paddingAngle={3}
                          stroke="none"
                        >
                          {o.severity.map((entry, idx) => (
                            <Cell key={idx} fill={SEV_COLORS[entry.name] || '#3B82F6'} />
                          ))}
                        </Pie>
                        <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                      </PieChart>
                    </ResponsiveContainer>
                    <div
                      style={{
                        position: 'absolute',
                        inset: 0,
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        pointerEvents: 'none'
                      }}
                    >
                      <span className="tabular-nums" style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-strong)' }}>
                        {d.issues}
                      </span>
                      <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Total</span>
                    </div>
                  </div>

                  <div style={{ flex: 1, minWidth: 130, display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {['critical', 'high', 'medium', 'low'].map((sev) => {
                      const row = o.severity.find((x) => x.name === sev);
                      const val = row ? row.value : 0;
                      const pct = d.issues ? Math.round((val / d.issues) * 100) : 0;
                      return (
                        <div key={sev} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.82rem' }}>
                          <span style={{ display: 'flex', alignItems: 'center', gap: 8, textTransform: 'capitalize' }}>
                            <span style={{ width: 9, height: 9, borderRadius: '50%', background: SEV_COLORS[sev] }} />
                            <span>{sev}</span>
                          </span>
                          <span className="tabular-nums" style={{ fontWeight: 700 }}>
                            {val} <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}>({pct}%)</span>
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <EmptyState icon={CheckCircle2} title="Zero issues detected" description="All audited pages passed without open warnings." />
              )}
            </div>
          </div>

          {/* Row 3: E. Recent SEO Issues + F. Recent Activity */}
          <div className="grid-2">
            <div className="card" style={{ marginBottom: 0 }}>
              <div className="card-header">
                <div>
                  <div className="card-title">Recent SEO Issues</div>
                  <div className="card-subtitle">Latest detected issues requiring review</div>
                </div>
                <button type="button" className="btn-secondary btn-sm" onClick={() => nav('/issues')}>
                  View All
                </button>
              </div>
              {issues.length ? (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Issue</th>
                        <th>Severity</th>
                        <th>Website</th>
                        <th>Status</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {issues.slice(0, 6).map((i) => (
                        <tr key={i.id}>
                          <td style={{ fontWeight: 600 }}>{i.title}</td>
                          <td><StatusBadge value={i.severity} /></td>
                          <td style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>{i.website_name}</td>
                          <td><StatusBadge value={i.status} /></td>
                          <td style={{ textAlign: 'right' }}>
                            <button type="button" className="btn-secondary btn-sm" onClick={() => setIssueModal(i)}>
                              View Details
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState icon={CheckCircle2} title="No issues detected" description="Run an SEO audit to inspect technical and content checks." />
              )}
            </div>

            <div className="card" style={{ marginBottom: 0 }}>
              <div className="card-header">
                <div>
                  <div className="card-title">Recent Activity</div>
                  <div className="card-subtitle">Audits, website updates & competitor discoveries</div>
                </div>
                <button type="button" className="btn-secondary btn-sm" onClick={() => nav('/history')}>
                  Full History
                </button>
              </div>
              {activityFeed.length ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {activityFeed.map((act) => (
                    <div
                      key={act.id}
                      className="card-subtle"
                      style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: '0.84rem', color: 'var(--text-strong)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {act.title}
                        </div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: 2 }}>
                          {act.sub} · {new Date(act.date).toLocaleDateString()}
                        </div>
                      </div>
                      <span className={`badge ${act.badgeCls}`}>{act.badge}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState icon={HistoryIcon} title="No recent activity" description="Audits and competitor scans will appear here." />
              )}
            </div>
          </div>
        </>
      )}

      {/* Quick Audit Modal */}
      <Modal
        open={quickOpen}
        onClose={() => setQuickOpen(false)}
        title="Run Quick SEO Audit"
        subtitle="Select a registered website to execute a live HTML & technical check."
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setQuickOpen(false)}>Cancel</button>
            <button type="button" disabled={!quickSid || auditing} onClick={runQuickAudit}>
              <Play size={14} />
              <span>{auditing ? 'Auditing…' : 'Start Audit'}</span>
            </button>
          </>
        }
      >
        <div>
          <label className="form-label">Target Website</label>
          <select value={quickSid} onChange={(e) => setQuickSid(e.target.value)} style={{ width: '100%' }}>
            {websites.map((w) => (
              <option key={w.id} value={w.id}>{w.name} ({w.url})</option>
            ))}
          </select>
        </div>
      </Modal>

      {/* Issue Details Modal */}
      <Modal
        open={!!issueModal}
        onClose={() => setIssueModal(null)}
        title={issueModal?.title || 'Issue Details'}
        subtitle={issueModal?.website_name}
        footer={
          <button type="button" onClick={() => { setIssueModal(null); nav('/issues'); }}>
            Manage in SEO Issues
          </button>
        }
      >
        {issueModal && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', gap: 8 }}>
              <StatusBadge value={issueModal.severity} />
              <StatusBadge value={issueModal.status} />
              <span className="badge badge-neutral">{issueModal.category}</span>
            </div>
            <div className="card-subtle">
              <b style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Observation</b>
              <p style={{ fontSize: '0.86rem', marginTop: 4 }}>{issueModal.description}</p>
            </div>
            <div style={{ background: 'var(--primary-soft)', border: '1px solid var(--primary-border)', padding: 12, borderRadius: 'var(--radius-sm)' }}>
              <b style={{ fontSize: '0.78rem', color: 'var(--cyan)' }}>Recommended Solution</b>
              <p style={{ fontSize: '0.86rem', marginTop: 4, fontWeight: 500 }}>{issueModal.recommendation}</p>
            </div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              URL: {issueModal.affected_url} · Detected {new Date(issueModal.detected_at).toLocaleString()}
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}

/* ==========================================================
   APP ROOT SHELL (SIDEBAR + TOPBAR + THEME + ROUTES)
   ========================================================== */
export default function App() {
  const loc = useLocation();
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [menu, setMenu] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [theme, setTheme] = useState(() => localStorage.getItem('seovista_theme') || 'dark');
  const [websites, setWebsites] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [searchQ, setSearchQ] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const authed = !!localStorage.getItem('token');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('seovista_theme', theme);
  }, [theme]);

  const fetchShellData = () => {
    call(api.get('/websites')).then(setWebsites).catch(() => {});
    call(api.get('/issues'))
      .then((iss) => setAlerts(iss.filter((i) => i.status !== 'resolved').slice(0, 6)))
      .catch(() => {});
  };

  useEffect(() => {
    if (authed) {
      call(api.get('/profile'))
        .then(setUser)
        .catch((err) => {
          if (err?.status === 401) {
            localStorage.removeItem('token');
            location.reload();
          }
        });
      fetchShellData();
    }
  }, [authed]);

  useEffect(() => {
    setNotifOpen(false);
    setProfileOpen(false);
    setSearchQ('');
  }, [loc.pathname]);

  if (!authed) {
    return (
      <Suspense fallback={<PageSkeleton cards={2} />}>
        <Routes>
          <Route path="*" element={<AuthPage />} />
        </Routes>
      </Suspense>
    );
  }

  const activeNav = ALL_NAV.find((n) => n.path === loc.pathname) || ALL_NAV[0];
  const out = () => {
    localStorage.removeItem('token');
    location.href = '/';
  };

  const qLower = searchQ.trim().toLowerCase();
  const searchMatches = qLower
    ? [
        ...ALL_NAV.filter((n) => n.title.toLowerCase().includes(qLower)).map((n) => ({
          label: n.title,
          sub: 'Navigate to module',
          path: n.path
        })),
        ...websites
          .filter((w) => w.name.toLowerCase().includes(qLower) || w.url.toLowerCase().includes(qLower))
          .map((w) => ({
            label: w.name,
            sub: w.url,
            path: `/audit?site=${w.id}`
          }))
      ].slice(0, 6)
    : [];

  const initials = (user?.name || user?.email || 'U')
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  return (
    <div className={`app-shell ${collapsed ? 'collapsed' : ''}`}>
      <div className={`sidebar-backdrop ${menu ? 'open' : ''}`} onClick={() => setMenu(false)} />

      {/* Sidebar */}
      <aside className={`side ${menu ? 'open' : ''}`}>
        <div className="side-header">
          <div className="side-brand">
            <div className="brand-mark">
              <Zap size={17} />
            </div>
            {!collapsed && (
              <div className="brand-text">
                <span className="brand-name">SEOVISTA</span>
                <span className="brand-tag">SEO Intelligence</span>
              </div>
            )}
          </div>
          <button
            type="button"
            className="collapse-btn desktop-only"
            onClick={() => setCollapsed(!collapsed)}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
          </button>
        </div>

        <div className="side-scroll">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              <div className="nav-group-label">{group.label}</div>
              <div className="side-nav-links">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.path}
                      to={item.path}
                      end={item.path === '/'}
                      onClick={() => setMenu(false)}
                      title={collapsed ? item.title : undefined}
                      className={({ isActive }) => (isActive ? 'active' : '')}
                    >
                      <Icon size={17} style={{ flexShrink: 0 }} />
                      {!collapsed && <span>{item.title}</span>}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {!collapsed && (
          <div className="side-footer">
            <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#22D3EE', boxShadow: '0 0 8px #22D3EE' }} />
            <span>PostgreSQL + Gemini Live</span>
          </div>
        )}
      </aside>

      {/* Main Viewport */}
      <div className="main-wrap">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="icon-btn mobile-only"
              onClick={() => setMenu(!menu)}
              aria-label="Open navigation menu"
            >
              <Menu size={18} />
            </button>
            <div>
              <div className="breadcrumb">
                <span>SEOVISTA</span>
                <span>/</span>
                <span>{activeNav.title}</span>
              </div>
              <div className="topbar-title">{activeNav.title}</div>
            </div>
          </div>

          <div className="topbar-right">
            <div className="topbar-search dropdown-wrap">
              <Search size={14} className="topbar-search-icon" />
              <input
                className="topbar-search-input"
                placeholder="Jump to page or website…"
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
              />
              {searchMatches.length > 0 && (
                <div className="dropdown-menu" style={{ left: 0, right: 'auto', width: 280 }}>
                  {searchMatches.map((m, idx) => (
                    <button
                      key={idx}
                      type="button"
                      className="dropdown-item"
                      onClick={() => {
                        setSearchQ('');
                        navigate(m.path);
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 600 }}>{m.label}</div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{m.sub}</div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Dark / Light Theme Toggle */}
            <button
              type="button"
              className="icon-btn"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              aria-label="Toggle color theme"
            >
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>

            {/* Notifications */}
            <div className="dropdown-wrap">
              <button
                type="button"
                className="icon-btn"
                onClick={() => {
                  setNotifOpen(!notifOpen);
                  setProfileOpen(false);
                }}
                aria-label="Notifications"
              >
                <Bell size={16} />
                {alerts.length > 0 && <span className="notif-dot" />}
              </button>

              {notifOpen && (
                <div className="dropdown-menu" style={{ width: 310 }}>
                  <div style={{ padding: '8px 10px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <b style={{ fontSize: '0.82rem' }}>Open SEO Alerts</b>
                    <span className="badge badge-cyan">{alerts.length}</span>
                  </div>
                  {alerts.length ? (
                    alerts.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        className="dropdown-item"
                        onClick={() => {
                          setNotifOpen(false);
                          navigate('/issues');
                        }}
                      >
                        <div style={{ width: '100%' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                            <b style={{ fontSize: '0.8rem', overflow: 'hidden', textOverflow: 'ellipsis' }}>{a.title}</b>
                            <StatusBadge value={a.severity} />
                          </div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 2 }}>
                            {a.website_name}
                          </div>
                        </div>
                      </button>
                    ))
                  ) : (
                    <div style={{ padding: 14, textAlign: 'center', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      No unresolved SEO alerts.
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Profile Dropdown */}
            <div className="dropdown-wrap">
              <button
                type="button"
                className="profile-trigger"
                onClick={() => {
                  setProfileOpen(!profileOpen);
                  setNotifOpen(false);
                }}
              >
                <div className="avatar-circle">{initials}</div>
                <span className="desktop-only">{user?.name || user?.email || 'Account'}</span>
                <ChevronDown size={14} color="var(--text-muted)" />
              </button>

              {profileOpen && (
                <div className="dropdown-menu">
                  <div style={{ padding: '8px 10px', borderBottom: '1px solid var(--border)', marginBottom: 4 }}>
                    <div style={{ fontWeight: 700, fontSize: '0.84rem', color: 'var(--text-strong)' }}>{user?.name}</div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>{user?.email}</div>
                  </div>
                  <button
                    type="button"
                    className="dropdown-item"
                    onClick={() => {
                      setProfileOpen(false);
                      navigate('/settings');
                    }}
                  >
                    <User size={15} />
                    <span>Account & Settings</span>
                  </button>
                  <button type="button" className="dropdown-item danger" onClick={out}>
                    <LogOut size={15} />
                    <span>Sign Out</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="main">
          <Suspense fallback={<PageSkeleton cards={2} />}>
            <Routes>
              <Route path="/" element={<Dashboard user={user} websites={websites} reloadWebsites={fetchShellData} />} />
              <Route path="/websites" element={<Websites />} />
              <Route path="/audit" element={<Audit />} />
              <Route path="/performance" element={<Performance />} />
              <Route path="/monitoring" element={<Monitoring />} />
              <Route path="/competitors" element={<Competitors />} />
              <Route path="/links" element={<BrokenLinks />} />
              <Route path="/keywords" element={<Keywords />} />
              <Route path="/issues" element={<Issues />} />
              <Route path="/history" element={<History />} />
              <Route path="/improvement" element={<Improvement />} />
              <Route path="/assistant" element={<Assistant />} />
              <Route path="/reports" element={<Reports />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="*" element={<Navigate to="/" />} />
            </Routes>
          </Suspense>
        </main>
      </div>

      {loc.pathname !== '/assistant' && (
        <ChatWidget activeWebsiteId={websites[0]?.id} websites={websites} />
      )}
    </div>
  );
}
