import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import {
  Gauge,
  Play,
  Smartphone,
  Monitor,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info
} from 'lucide-react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer
} from 'recharts';
import api, { call } from '../services/api.js';
import { useSites, SiteSelect } from './Sites.jsx';
import {
  ScoreRing,
  StatusBadge,
  ProgressBar,
  PageSkeleton,
  EmptyState
} from '../components/ui.jsx';

const TOOLTIP_STYLE = {
  backgroundColor: '#101A2C',
  border: '1px solid rgba(148, 163, 184, 0.25)',
  borderRadius: 10,
  color: '#F8FAFC',
  fontSize: '0.82rem'
};

function fmtMs(v) {
  if (v == null || Number.isNaN(Number(v))) return 'Not measured';
  if (v >= 1000) return `${(Number(v) / 1000).toFixed(2)} s`;
  return `${Math.round(Number(v))} ms`;
}

function fmtCls(v) {
  if (v == null || Number.isNaN(Number(v))) return 'Not measured';
  return String(v);
}

function normalizeRecord(rec) {
  if (!rec) return null;
  return {
    id: rec.id,
    available: !!rec.available,
    fetched_at: rec.created_at,
    reason: rec.unavailable_reason || null,
    mobile: rec.mobile_data || null,
    desktop: rec.desktop_data || null,
    recommendations: Array.isArray(rec.recommendations) ? rec.recommendations : [],
    distinction_note:
      'Lighthouse Lab metrics reflect synthetic single-page runs; CrUX Field metrics reflect 28-day real-user Chrome traffic when volume is sufficient.'
  };
}

export default function Performance() {
  const { sites, sid, setSid, loaded } = useSites();
  const [history, setHistory] = useState([]);
  const [current, setCurrent] = useState(null);
  const [strategy, setStrategy] = useState('mobile');
  const [loading, setLoading] = useState(false);
  const [running, setRunning] = useState(false);

  const loadHistory = async (targetSid) => {
    if (!targetSid) return;
    setLoading(true);
    try {
      const rows = await call(api.get(`/websites/${targetSid}/performance`));
      setHistory(rows);
      setCurrent(rows.length ? normalizeRecord(rows[0]) : null);
    } catch (e) {
      toast.error(e.message);
      setHistory([]);
      setCurrent(null);
    }
    setLoading(false);
  };

  useEffect(() => {
    if (sid) loadHistory(sid);
  }, [sid]);

  const runAnalysis = async () => {
    if (!sid) return;
    setRunning(true);
    try {
      const res = await call(api.post(`/websites/${sid}/performance`));
      setCurrent({
        id: res.record?.id,
        available: !!res.available,
        fetched_at: res.fetched_at || res.record?.created_at || new Date().toISOString(),
        reason: res.reason || res.record?.unavailable_reason || null,
        mobile: res.mobile || null,
        desktop: res.desktop || null,
        recommendations: res.recommendations || [],
        distinction_note: res.distinction_note
      });
      await loadHistory(sid);
      if (res.available) {
        toast.success('PageSpeed performance analysis completed');
      } else {
        toast(res.reason || 'Google PageSpeed Insights unavailable right now', { icon: 'ℹ️' });
      }
    } catch (e) {
      toast.error(e.message);
    }
    setRunning(false);
  };

  if (!loaded) return <PageSkeleton cards={2} />;

  const activeData = current ? (strategy === 'mobile' ? current.mobile : current.desktop) : null;
  const lab = activeData?.lighthouse_lab || null;
  const field = activeData?.crux_field_data || null;
  const chartData = [...history]
    .filter((h) => h.available)
    .reverse()
    .map((h) => ({
      date: new Date(h.created_at).toLocaleDateString(),
      Mobile: h.mobile_score,
      Desktop: h.desktop_score
    }));

  return (
    <>
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <span style={{ fontWeight: 600, fontSize: '0.85rem', color: 'var(--text-muted)' }}>Website:</span>
            <SiteSelect sites={sites} sid={sid} setSid={setSid} />
          </div>
          <button disabled={!sid || running} onClick={runAnalysis}>
            <Play size={15} />
            <span>{running ? 'Running Lighthouse…' : 'Run Performance Analysis'}</span>
          </button>
        </div>
        <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: 8 }}>
          Real-time Google PageSpeed Insights v5 audit for Mobile & Desktop. Severe Lighthouse diagnostics automatically sync into Issue Management.
        </p>
      </div>

      {loading ? (
        <PageSkeleton cards={2} />
      ) : !current ? (
        <div className="card">
          <EmptyState
            icon={Gauge}
            title="No performance analysis stored yet"
            description="Run a Mobile & Desktop PageSpeed Insights check to record Core Web Vitals, Lighthouse category scores, and actionable recommendations."
          />
        </div>
      ) : !current.available ? (
        <div className="card">
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: 12,
              padding: 16,
              borderRadius: 'var(--radius-sm)',
              background: 'var(--warning-bg)',
              border: '1px solid rgba(245, 158, 11, 0.35)'
            }}
          >
            <AlertTriangle size={20} color="var(--warning-text)" style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <b style={{ color: 'var(--warning-text)', fontSize: '0.92rem' }}>
                Google PageSpeed Insights Data Unavailable
              </b>
              <p style={{ fontSize: '0.84rem', marginTop: 4 }}>
                {current.reason || 'Google PageSpeed Insights could not be reached or hit public API rate limits.'}
              </p>
              <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: 6 }}>
                SEOVISTA strictly avoids fabricating Lighthouse scores or Core Web Vitals when external telemetry is unavailable. Configure <code>PAGESPEED_API_KEY</code> on the server for dedicated quota.
              </p>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 18 }}>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className={strategy === 'mobile' ? 'btn-sm' : 'btn-secondary btn-sm'}
                  onClick={() => setStrategy('mobile')}
                >
                  <Smartphone size={14} /> Mobile ({current.mobile?.lighthouse_lab?.performance_score ?? 'N/A'})
                </button>
                <button
                  type="button"
                  className={strategy === 'desktop' ? 'btn-sm' : 'btn-secondary btn-sm'}
                  onClick={() => setStrategy('desktop')}
                >
                  <Monitor size={14} /> Desktop ({current.desktop?.lighthouse_lab?.performance_score ?? 'N/A'})
                </button>
              </div>
              <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 6 }}>
                <Clock size={13} /> Measured {new Date(current.fetched_at).toLocaleString()}
              </span>
            </div>

            <div className="kpi-grid">
              {[
                { label: 'Performance', val: lab?.performance_score },
                { label: 'Accessibility', val: lab?.accessibility_score },
                { label: 'Best Practices', val: lab?.best_practices_score },
                { label: 'Lighthouse SEO', val: lab?.seo_score }
              ].map((m) => (
                <div key={m.label} className="stat-card" style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <ScoreRing score={m.val} size={74} stroke={7} label={null} />
                  <div>
                    <div className="stat-label">{m.label}</div>
                    <div style={{ fontSize: '1.15rem', fontWeight: 700, marginTop: 2 }}>
                      {m.val != null ? `${m.val}/100` : 'Unavailable'}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid-2">
            <div className="card">
              <div className="card-header">
                <div>
                  <h3>Lighthouse Synthetic Lab Metrics</h3>
                  <p className="card-subtitle">{lab?.source || 'Simulated page load telemetry'}</p>
                </div>
                <span className="badge badge-info">{strategy.toUpperCase()}</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
                {[
                  ['LCP (Largest Contentful Paint)', fmtMs(lab?.lcp_ms)],
                  ['INP (Interaction to Next Paint)', fmtMs(lab?.inp_ms)],
                  ['CLS (Cumulative Layout Shift)', fmtCls(lab?.cls)],
                  ['FCP (First Contentful Paint)', fmtMs(lab?.fcp_ms)],
                  ['Speed Index', fmtMs(lab?.speed_index_ms)],
                  ['TBT (Total Blocking Time)', fmtMs(lab?.tbt_ms)]
                ].map(([label, val]) => (
                  <div key={label} className="card-subtle">
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>{label}</div>
                    <div style={{ fontSize: '1.05rem', fontWeight: 700, marginTop: 4 }}>{val}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="card">
              <div className="card-header">
                <div>
                  <h3>Real-User Field Data (CrUX)</h3>
                  <p className="card-subtitle">{field?.source || '28-day Chrome User Experience Report'}</p>
                </div>
                <span className={`badge ${field && field.available !== false ? 'badge-success' : 'badge-neutral'}`}>
                  {field && field.available !== false ? (field.overall_category || 'Available') : 'Unavailable'}
                </span>
              </div>
              {field && field.available !== false ? (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
                  {[
                    ['Field LCP (p75)', fmtMs(field.lcp_ms_p75)],
                    ['Field INP (p75)', fmtMs(field.inp_ms_p75)],
                    ['Field CLS (p75)', fmtCls(field.cls_p75)],
                    ['Field FCP (p75)', fmtMs(field.fcp_ms_p75)],
                    ['Field TTFB (p75)', fmtMs(field.ttfb_ms_p75)]
                  ].map(([label, val]) => (
                    <div key={label} className="card-subtle">
                      <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>{label}</div>
                      <div style={{ fontSize: '1.05rem', fontWeight: 700, marginTop: 4 }}>{val}</div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="card-subtle" style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                  <Info size={18} color="var(--cyan)" style={{ flexShrink: 0, marginTop: 2 }} />
                  <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                    {field?.note || 'Insufficient real-user Chrome traffic volume (CrUX) for this URL. Synthetic Lighthouse metrics on the left still reflect actual measured page performance.'}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <div>
                <h3>Actionable Optimization Diagnostics ({current.recommendations?.length || 0})</h3>
                <p className="card-subtitle">Audits scoring below 90/100 across Mobile and Desktop strategies.</p>
              </div>
            </div>
            {current.recommendations?.length ? (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Diagnostic</th>
                      <th>Strategy</th>
                      <th>Score</th>
                      <th>Impact / Reading</th>
                    </tr>
                  </thead>
                  <tbody>
                    {current.recommendations.map((rec, idx) => (
                      <tr key={`${rec.strategy}-${rec.id}-${idx}`}>
                        <td>
                          <b>{rec.title}</b>
                          <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: 2 }}>
                            {rec.description}
                          </div>
                        </td>
                        <td><span className="badge badge-neutral">{String(rec.strategy || 'mobile').toUpperCase()}</span></td>
                        <td style={{ width: 140 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <b>{rec.score}</b>
                            <ProgressBar value={rec.score} />
                          </div>
                        </td>
                        <td>
                          <StatusBadge value={rec.severity} />{' '}
                          <span style={{ fontSize: '0.8rem', marginLeft: 6 }}>{rec.displayValue || 'Review'}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--success-text)', fontSize: '0.88rem' }}>
                <CheckCircle2 size={17} /> All sampled Lighthouse diagnostics passed 90+.
              </div>
            )}
          </div>
        </>
      )}

      {history.length > 0 && (
        <div className="card">
          <div className="card-header">
            <div>
              <h3>Stored Performance Audit History ({history.length})</h3>
              <p className="card-subtitle">PostgreSQL record of Mobile and Desktop Lighthouse performance scans.</p>
            </div>
          </div>
          {chartData.length > 1 && (
            <div style={{ width: '100%', height: 220, marginBottom: 18 }}>
              <ResponsiveContainer>
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                  <XAxis dataKey="date" stroke="var(--text-muted)" fontSize={12} />
                  <YAxis domain={[0, 100]} stroke="var(--text-muted)" fontSize={12} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Line type="monotone" dataKey="Mobile" stroke="#22D3EE" strokeWidth={2.5} dot={{ r: 3 }} />
                  <Line type="monotone" dataKey="Desktop" stroke="#6957E8" strokeWidth={2.5} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Measured At</th>
                  <th>Status</th>
                  <th>Mobile</th>
                  <th>Desktop</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {history.map((h) => (
                  <tr key={h.id}>
                    <td className="tabular-nums">{new Date(h.created_at).toLocaleString()}</td>
                    <td>
                      <span className={`badge ${h.available ? 'badge-success' : 'badge-warning'}`}>
                        {h.available ? 'Measured' : 'Unavailable'}
                      </span>
                    </td>
                    <td>{h.mobile_score != null ? `${h.mobile_score}/100` : 'N/A'}</td>
                    <td>{h.desktop_score != null ? `${h.desktop_score}/100` : 'N/A'}</td>
                    <td>
                      <button type="button" className="btn-secondary btn-sm" onClick={() => setCurrent(normalizeRecord(h))}>
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}
