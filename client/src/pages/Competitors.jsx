import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import api, { call } from '../services/api.js';

export default function Competitors() {
  const [sites, setSites] = useState([]);
  const [sid, setSid] = useState('');
  const [st, setSt] = useState(null);
  const [d, setD] = useState(null);
  const [busy, setBusy] = useState('');
  const [url, setUrl] = useState('');
  const [sel, setSel] = useState([]);
  const [cmp, setCmp] = useState(null);
  const [activeTab, setActiveTab] = useState('direct'); // direct | indirect | publications | tracked
  const [inspectAudit, setInspectAudit] = useState(null);
  const [auditHistory, setAuditHistory] = useState(null);

  useEffect(() => {
    call(api.get('/websites')).then(w => {
      setSites(w);
      if (w[0]) setSid(w[0].id);
    });
    call(api.get('/competitors/status')).then(setSt);
  }, []);

  const load = () => sid && call(api.get(`/websites/${sid}/competitors`)).then(setD).catch(e => toast.error(e.message));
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
      msg && toast.success(msg);
      await load();
    } catch (e) {
      toast.error(e.message);
    }
    setBusy('');
  };

  const tog = id => setSel(s => s.includes(id) ? s.filter(x => x !== id) : [...s, id]);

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

  // Group suggestions by 6 categories
  const suggestions = d?.suggestions || [];
  const directComps = suggestions.filter(s => (s.classification || '').toUpperCase().includes('DIRECT'));
  const indirectComps = suggestions.filter(s => (s.classification || '').toUpperCase().includes('INDIRECT'));
  const otherSites = suggestions.filter(s => {
    const c = (s.classification || '').toUpperCase();
    return !c.includes('DIRECT') && !c.includes('INDIRECT');
  });

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <div>
          <h2 style={{ margin: '0 0 4px' }}>Competitor Intelligence Platform</h2>
          <small style={{ color: 'var(--color-text-muted)' }}>
            Intelligent Google search discovery, 6-category classification, on-page audits, and AI strategy
          </small>
        </div>
      </div>

      {/* Target Website & Discovery Trigger */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <label><b>Target Website:</b></label>
            <select value={sid} onChange={e => setSid(e.target.value)}>
              {sites.map(s => <option key={s.id} value={s.id}>{s.name} ({s.url})</option>)}
            </select>
          </div>

          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <button
              disabled={!st?.discovery_configured || busy === 'disc' || !sid}
              onClick={() => run('disc', async () => {
                const r = await call(api.post(`/websites/${sid}/competitors/discover`));
                toast.success(`Discovered ${r.found} candidates across Google search!`);
              })}
            >
              {busy === 'disc' ? 'Searching & Classifying…' : 'Run Intelligent Discovery'}
            </button>
          </div>
        </div>

        <p style={{ margin: '12px 0 0', fontSize: '0.85rem', color: '#475569' }}>
          <b>Engine Status:</b> {st?.message}
        </p>
      </div>

      {/* Category Navigation Tabs */}
      <div style={{ display: 'flex', gap: 8, margin: '0 0 16px' }}>
        {[
          ['direct', `Direct Competitors (${directComps.length})`],
          ['indirect', `Indirect Competitors (${indirectComps.length})`],
          ['publications', `Publications & Other Sites (${otherSites.length})`],
          ['tracked', `Tracked Competitors (${d?.saved.length || 0})`]
        ].map(([k, label]) => (
          <button
            key={k}
            className={activeTab === k ? '' : 'btn-secondary'}
            onClick={() => setActiveTab(k)}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB A: DIRECT COMPETITORS */}
      {activeTab === 'direct' && (
        <div className="card">
          <h3 style={{ margin: '0 0 8px' }}>Direct Competitors</h3>
          <p style={{ color: '#64748b', fontSize: '0.85rem', margin: '0 0 16px' }}>
            Businesses providing identical or closely substitutable products and services to the same target market.
          </p>

          {!directComps.length && (
            <div style={{ textAlign: 'center', padding: '24px 0', color: '#64748b' }}>
              No direct competitors discovered yet. Click <b>"Run Intelligent Discovery"</b> above to find search rivals.
            </div>
          )}

          {directComps.map(x => (
            <CompetitorCard
              key={x.id}
              item={x}
              onTrack={() => run('a' + x.id, () => call(api.post(`/discoveries/${x.id}/add`)), 'Added to tracked competitors')}
              onIgnore={() => run('i' + x.id, () => call(api.post(`/discoveries/${x.id}/ignore`)), 'Ignored suggestion')}
            />
          ))}
        </div>
      )}

      {/* TAB B: INDIRECT COMPETITORS */}
      {activeTab === 'indirect' && (
        <div className="card">
          <h3 style={{ margin: '0 0 8px' }}>Indirect Competitors</h3>
          <p style={{ color: '#64748b', fontSize: '0.85rem', margin: '0 0 16px' }}>
            Businesses solving a similar customer need through alternative products, models, or complementary services.
          </p>

          {!indirectComps.length && (
            <div style={{ textAlign: 'center', padding: '24px 0', color: '#64748b' }}>
              No indirect competitors found yet.
            </div>
          )}

          {indirectComps.map(x => (
            <CompetitorCard
              key={x.id}
              item={x}
              onTrack={() => run('a' + x.id, () => call(api.post(`/discoveries/${x.id}/add`)), 'Added to tracked competitors')}
              onIgnore={() => run('i' + x.id, () => call(api.post(`/discoveries/${x.id}/ignore`)), 'Ignored suggestion')}
            />
          ))}
        </div>
      )}

      {/* TAB C: INDUSTRY PUBLICATIONS, BLOGS & REVIEWS */}
      {activeTab === 'publications' && (
        <div className="card">
          <h3 style={{ margin: '0 0 8px' }}>Industry Publications, Blogs, Forums & Review Platforms</h3>
          <p style={{ color: '#64748b', fontSize: '0.85rem', margin: '0 0 16px' }}>
            Informational and authority websites ranking for your target keywords. These are organic SEO benchmark opportunities, not direct commercial businesses.
          </p>

          {!otherSites.length && (
            <div style={{ textAlign: 'center', padding: '24px 0', color: '#64748b' }}>
              No publications or directory sites identified yet.
            </div>
          )}

          {otherSites.map(x => (
            <CompetitorCard
              key={x.id}
              item={x}
              onTrack={() => run('a' + x.id, () => call(api.post(`/discoveries/${x.id}/add`)), 'Added to tracked competitors')}
              onIgnore={() => run('i' + x.id, () => call(api.post(`/discoveries/${x.id}/ignore`)), 'Ignored suggestion')}
            />
          ))}
        </div>
      )}

      {/* TAB D: TRACKED COMPETITORS */}
      {activeTab === 'tracked' && (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h3 style={{ margin: 0 }}>Tracked Competitors</h3>
            <span style={{ fontSize: '0.85rem', color: '#64748b' }}>
              Select up to 5 competitors to run a side-by-side technical comparison
            </span>
          </div>

          {/* Manual Add Form */}
          <form
            onSubmit={e => {
              e.preventDefault();
              run('m', async () => {
                await call(api.post(`/websites/${sid}/competitors`, { url }));
                setUrl('');
              }, 'Competitor added');
            }}
            style={{ display: 'flex', gap: 8, marginBottom: 16 }}
          >
            <input
              placeholder="https://competitor.com"
              value={url}
              onChange={e => setUrl(e.target.value)}
              style={{ minWidth: 280, flex: 1 }}
            />
            <button>Add Manually</button>
          </form>

          {!d?.saved.length && (
            <div style={{ textAlign: 'center', padding: '20px 0', color: '#64748b' }}>
              No competitors tracked yet. Track suggested competitors from discovery or add one manually above.
            </div>
          )}

          {d?.saved.map(c => (
            <div
              key={c.id}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '12px 14px',
                border: '1px solid #e2e8f0',
                borderRadius: 8,
                marginBottom: 8,
                background: sel.includes(c.id) ? '#f0fdf4' : '#fff'
              }}
            >
              <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={sel.includes(c.id)}
                  onChange={() => tog(c.id)}
                />
                <div>
                  <b style={{ fontSize: '0.95rem' }}>{c.competitor_name}</b>{' '}
                  <span style={{ color: '#64748b', fontSize: '0.85rem' }}>({c.competitor_domain})</span>
                  <div style={{ fontSize: '0.78rem', color: '#475569', marginTop: 2 }}>
                    Classification: <b>{c.classification || 'DIRECT COMPETITOR'}</b> · Source: {c.added_source}
                    {c.latest_score != null && (
                      <span style={{ marginLeft: 10, color: '#166534', fontWeight: 600 }}>
                        Latest Audit: {c.latest_score}/100
                      </span>
                    )}
                  </div>
                </div>
              </label>

              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  className="btn-secondary"
                  disabled={busy === 'aud-' + c.id}
                  onClick={() => runCompetitorAudit(c)}
                >
                  {busy === 'aud-' + c.id ? 'Auditing…' : 'Run Audit'}
                </button>
                <button
                  className="btn-secondary"
                  onClick={() => loadCompetitorHistory(c)}
                >
                  Audit History
                </button>
                <button
                  className="btn-danger"
                  onClick={() => confirm(`Remove ${c.competitor_name}?`) && run('r', () => call(api.delete('/competitors/' + c.id)))}
                >
                  Remove
                </button>
              </div>
            </div>
          ))}

          {d?.saved.length > 0 && (
            <div style={{ marginTop: 16 }}>
              <button
                disabled={!sel.length || busy === 'cmp'}
                onClick={() => run('cmp', async () => setCmp(await call(api.post(`/websites/${sid}/competitors/compare`, { competitor_ids: sel }))))}
              >
                {busy === 'cmp' ? 'Comparing Websites…' : `Compare Selected (${sel.length})`}
              </button>
            </div>
          )}
        </div>
      )}

      {/* INDIVIDUAL COMPETITOR AUDIT INSPECTION DRAWER */}
      {inspectAudit && (
        <div className="card" style={{ border: '2px solid #6366f1', background: '#fafafa' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ margin: 0, color: '#1e1b4b' }}>
              Individual Competitor SEO Audit: {inspectAudit.name} ({inspectAudit.domain})
            </h3>
            <button className="btn-secondary" onClick={() => setInspectAudit(null)}>Close</button>
          </div>

          <div style={{ display: 'flex', gap: 16, margin: '14px 0', alignItems: 'center' }}>
            <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#4338ca' }}>
              {inspectAudit.audit.overall}/100
            </div>
            <div style={{ fontSize: '0.85rem', color: '#475569' }}>
              <b>Category Scores:</b> {Object.entries(inspectAudit.audit.categories).map(([k, v]) => `${k}: ${v ?? 'n/a'}`).join(' · ')}
            </div>
          </div>

          {/* Measured technical facts only */}
          <h4>Measured Technical Checks</h4>
          <table>
            <thead>
              <tr>
                <th>SEO Factor</th>
                <th>Status</th>
                <th>Measured Observation</th>
              </tr>
            </thead>
            <tbody>
              {inspectAudit.audit.checks.map(c => (
                <tr key={c.id}>
                  <td><b>{c.id.toUpperCase()}</b></td>
                  <td>
                    <span style={{
                      padding: '2px 6px',
                      borderRadius: 4,
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      background: c.status === 'pass' ? '#dcfce7' : c.status === 'warn' ? '#fef3c7' : '#fee2e2',
                      color: c.status === 'pass' ? '#166534' : c.status === 'warn' ? '#854d0e' : '#991b1b'
                    }}>
                      {c.status.toUpperCase()}
                    </span>
                  </td>
                  <td>{c.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <small style={{ color: '#64748b', display: 'block', marginTop: 10 }}>
            Note: Backlinks, domain authority, and organic traffic are not estimated or fabricated.
          </small>
        </div>
      )}

      {/* COMPETITOR AUDIT HISTORY */}
      {auditHistory && (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3>Audit History: {auditHistory.competitor.competitor_name}</h3>
            <button className="btn-secondary" onClick={() => setAuditHistory(null)}>Close</button>
          </div>
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Overall Score</th>
                <th>Category Scores</th>
              </tr>
            </thead>
            <tbody>
              {auditHistory.audits.map(a => (
                <tr key={a.id}>
                  <td>{new Date(a.created_at).toLocaleString()}</td>
                  <td><b>{a.overall_score}/100</b></td>
                  <td><small>{JSON.stringify(a.category_scores)}</small></td>
                </tr>
              ))}
              {!auditHistory.audits.length && <tr><td colSpan="3">No historical audits yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {/* MULTI-COMPETITOR COMPARISON DASHBOARD & AI STRATEGY */}
      {cmp && (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ margin: 0 }}>SEO Benchmark Comparison Matrix</h3>
            <button className="btn-secondary" onClick={() => setCmp(null)}>Hide Comparison</button>
          </div>

          <div style={{ height: 260, marginTop: 14 }}>
            <ResponsiveContainer>
              <BarChart data={[
                { name: `You (${cmp.own.name})`, score: cmp.own.overall },
                ...cmp.competitors.filter(c => !c.unavailable).map(c => ({ name: c.name, score: c.overall }))
              ]}>
                <XAxis dataKey="name" />
                <YAxis domain={[0, 100]} />
                <Tooltip />
                <Bar dataKey="score" fill="#6366f1" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <table style={{ marginTop: 20 }}>
            <thead>
              <tr>
                <th>Technical SEO Metric</th>
                <th>Your Site</th>
                {cmp.competitors.map(c => <th key={c.id}>{c.name}</th>)}
              </tr>
            </thead>
            <tbody>
              {cmp.table.map(r => (
                <tr key={r.id}>
                  <td><b>{r.label}</b></td>
                  <td>{r.own}</td>
                  {r.competitors.map((v, i) => <td key={i}>{v}</td>)}
                </tr>
              ))}
            </tbody>
          </table>

          {/* AI PRIORITIZED COMPETITIVE STRATEGY */}
          {cmp.ai_strategy && (
            <div style={{ marginTop: 24, borderTop: '2px solid #6366f1', paddingTop: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ margin: 0, color: '#4338ca' }}>AI Prioritized Competitive SEO Strategy</h3>
                <span style={{ fontSize: '0.8rem', background: '#e0e7ff', color: '#3730a3', padding: '3px 8px', borderRadius: 4 }}>
                  Powered by Google Gemini
                </span>
              </div>

              <p style={{ marginTop: 8 }}><b>Executive Summary:</b> {cmp.ai_strategy.executive_summary}</p>

              {cmp.ai_strategy.top_competitor_to_benchmark && (
                <div style={{ background: '#f8fafc', borderLeft: '4px solid #6366f1', padding: 12, margin: '12px 0', borderRadius: 4 }}>
                  <b>Key Competitor to Benchmark Against:</b> {cmp.ai_strategy.top_competitor_to_benchmark.name} ({cmp.ai_strategy.top_competitor_to_benchmark.score}/100)
                  <div style={{ fontSize: '0.85rem', color: '#475569', marginTop: 4 }}>
                    {cmp.ai_strategy.top_competitor_to_benchmark.why_benchmark_against}
                  </div>
                </div>
              )}

              {/* HIGH PRIORITY */}
              {cmp.ai_strategy.high_priority?.length > 0 && (
                <div style={{ marginTop: 14 }}>
                  <h4 style={{ color: '#b91c1c', margin: '0 0 8px' }}>🚨 HIGH PRIORITY (Immediate Attention)</h4>
                  {cmp.ai_strategy.high_priority.map((p, idx) => (
                    <StrategyItem key={idx} item={p} color="#fee2e2" />
                  ))}
                </div>
              )}

              {/* MEDIUM PRIORITY */}
              {cmp.ai_strategy.medium_priority?.length > 0 && (
                <div style={{ marginTop: 14 }}>
                  <h4 style={{ color: '#b45309', margin: '0 0 8px' }}>⚠️ MEDIUM PRIORITY (Strengthen Positioning)</h4>
                  {cmp.ai_strategy.medium_priority.map((p, idx) => (
                    <StrategyItem key={idx} item={p} color="#fef3c7" />
                  ))}
                </div>
              )}

              {/* LOW PRIORITY */}
              {cmp.ai_strategy.low_priority?.length > 0 && (
                <div style={{ marginTop: 14 }}>
                  <h4 style={{ color: '#15803d', margin: '0 0 8px' }}>💡 LOW PRIORITY (Incremental Opportunities)</h4>
                  {cmp.ai_strategy.low_priority.map((p, idx) => (
                    <StrategyItem key={idx} item={p} color="#f0fdf4" />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Measured Rule-Based Insights */}
          <div style={{ marginTop: 20 }}>
            <h4>Measured Rule-Based Insights</h4>
            {cmp.insights.map((t, i) => <p key={i} style={{ margin: '4px 0', fontSize: '0.9rem' }}>• {t}</p>)}
            <small style={{ color: '#64748b' }}>{cmp.note}</small>
          </div>
        </div>
      )}
    </>
  );
}

// Subcomponent: Competitor Card
function CompetitorCard({ item, onTrack, onIgnore }) {
  const badgeColor = {
    'DIRECT COMPETITOR': { bg: '#fee2e2', text: '#991b1b' },
    'INDIRECT COMPETITOR': { bg: '#fef3c7', text: '#92400e' },
    'INDUSTRY PUBLICATION': { bg: '#e0e7ff', text: '#3730a3' },
    'BLOG / FORUM': { bg: '#f1f5f9', text: '#475569' },
    'REVIEW PLATFORM': { bg: '#fce7f3', text: '#9d174d' },
    'NON-COMPETITOR': { bg: '#f3f4f6', text: '#374151' }
  }[item.classification] || { bg: '#f1f5f9', text: '#334155' };

  return (
    <div style={{ borderBottom: '1px solid #e2e8f0', padding: '14px 0' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <div>
          <b style={{ fontSize: '1.05rem', color: '#0f172a' }}>{item.competitor_name}</b>{' '}
          <span style={{ color: '#64748b' }}>({item.discovered_domain})</span>
          {item.industry && <span style={{ marginLeft: 8, fontSize: '0.8rem', color: '#6b7280' }}>· {item.industry}</span>}
        </div>

        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <span style={{
            background: badgeColor.bg,
            color: badgeColor.text,
            padding: '3px 8px',
            borderRadius: 4,
            fontSize: '0.75rem',
            fontWeight: 700
          }}>
            {item.classification}
          </span>
          <span style={{
            background: item.relevance_score >= 0.7 ? '#dcfce7' : '#f1f5f9',
            color: item.relevance_score >= 0.7 ? '#166534' : '#334155',
            padding: '3px 8px',
            borderRadius: 4,
            fontSize: '0.75rem',
            fontWeight: 600
          }}>
            Relevance: {Math.round(item.relevance_score * 100)}%
          </span>
        </div>
      </div>

      <p style={{ margin: '6px 0 4px', fontSize: '0.88rem' }}>
        <b>Business Profile:</b> {item.relevance_reason}
      </p>

      {item.seo_strategy && (
        <p style={{ margin: '4px 0', fontSize: '0.84rem', color: '#2563eb' }}>
          <b>SEO Strategy:</b> {item.seo_strategy}
        </p>
      )}

      {item.recommendations?.takeaway && (
        <p style={{ margin: '4px 0', fontSize: '0.84rem', color: '#059669' }}>
          <b>Actionable Takeaway:</b> {item.recommendations.takeaway}
        </p>
      )}

      <div style={{ marginTop: 8, display: 'flex', gap: 8, alignItems: 'center' }}>
        <button onClick={onTrack}>Track Competitor</button>
        <button className="btn-secondary" onClick={onIgnore}>Ignore</button>
        <small style={{ color: '#94a3b8', marginLeft: 8 }}>Discovered via {item.discovery_source}</small>
      </div>
    </div>
  );
}

// Subcomponent: Strategy Item
function StrategyItem({ item, color }) {
  return (
    <div style={{ background: color, border: '1px solid #cbd5e1', borderRadius: 6, padding: 12, marginBottom: 10 }}>
      <b>Problem:</b> {item.identified_problem}
      <div style={{ fontSize: '0.85rem', margin: '4px 0' }}>
        <b>Evidence:</b> {item.supporting_evidence} · <b>Competitor Advantage:</b> {item.competitor_comparison}
      </div>
      <div style={{ fontSize: '0.85rem', margin: '4px 0', color: '#1e3a8a' }}>
        <b>Actionable Correction:</b> {item.recommended_correction}
      </div>
      {item.suggested_content && (
        <div style={{ background: '#fff', padding: 8, borderRadius: 4, margin: '6px 0', fontSize: '0.85rem', borderLeft: '3px solid #6366f1' }}>
          <code>{item.suggested_content}</code>
        </div>
      )}
      <small style={{ color: '#065f46', fontWeight: 600 }}>
        Expected SEO Benefit: {item.expected_seo_benefit}
      </small>
    </div>
  );
}
