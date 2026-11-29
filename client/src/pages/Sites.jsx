import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import api, { call } from '../services/api.js';

export function useSites() {
  const [sites, setSites] = useState([]);
  const [sid, setSid] = useState('');
  const [loaded, setLoaded] = useState(false);

  const load = () =>
    call(api.get('/websites'))
      .then(w => {
        setSites(w);
        setSid(s => s || (w[0]?.id ?? ''));
        setLoaded(true);
      })
      .catch(e => toast.error(e.message));

  useEffect(() => {
    load();
  }, []);

  return { sites, sid, setSid, loaded, reload: load };
}

export const SiteSelect = ({ sites, sid, setSid }) =>
  sites.length ? (
    <select value={sid} onChange={e => setSid(e.target.value)}>
      {sites.map(s => (
        <option key={s.id} value={s.id}>
          {s.name} ({s.url})
        </option>
      ))}
    </select>
  ) : (
    <div className="card">No websites yet. Add one under My Websites.</div>
  );

export function Websites() {
  const { sites, reload } = useSites();
  const [f, setF] = useState({ name: '', url: '' });
  const [busy, setBusy] = useState(0);
  const [res, setRes] = useState(null);

  const add = async e => {
    e.preventDefault();
    try {
      await call(api.post('/websites', f));
      setF({ name: '', url: '' });
      toast.success('Website added');
      reload();
    } catch (x) {
      toast.error(x.message);
    }
  };

  const audit = async id => {
    setBusy(id);
    try {
      const d = await call(api.post(`/websites/${id}/audit`));
      setRes(d);
      toast.success('Audit complete: ' + d.audit.overall_score + '/100');
      reload();
    } catch (x) {
      toast.error(x.message);
    }
    setBusy(0);
  };

  const edit = async w => {
    const name = prompt('Website name', w.name);
    if (!name) return;
    const url = prompt('URL', w.url);
    if (!url) return;
    try {
      await call(api.patch('/websites/' + w.id, { name, url }));
      toast.success('Updated');
      reload();
    } catch (x) {
      toast.error(x.message);
    }
  };

  const del = async id => {
    if (confirm('Delete this website and all its data?')) {
      await call(api.delete('/websites/' + id));
      reload();
    }
  };

  return (
    <>
      <form className="card" onSubmit={add}>
        <input required placeholder="Website Name" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} />
        <input required placeholder="https://example.com" value={f.url} onChange={e => setF({ ...f, url: e.target.value })} />
        <button>Add Website</button>
      </form>

      <div className="card">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>URL</th>
              <th>Latest Score</th>
              <th>Score Change</th>
              <th>Added</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {sites.map(x => {
              const diff = x.previous_score != null ? x.latest_score - x.previous_score : null;
              return (
                <tr key={x.id}>
                  <td><b>{x.name}</b></td>
                  <td>{x.url}</td>
                  <td><b>{x.latest_score ?? '–'}</b>/100</td>
                  <td>
                    {diff != null ? (
                      <span style={{ fontWeight: 600, color: diff > 0 ? '#166534' : diff < 0 ? '#dc2626' : '#6b7280' }}>
                        {diff > 0 ? `+${diff}` : diff}
                      </span>
                    ) : (
                      '–'
                    )}
                  </td>
                  <td>{new Date(x.created_at).toLocaleDateString()}</td>
                  <td>
                    <button disabled={busy === x.id} onClick={() => audit(x.id)}>
                      {busy === x.id ? 'Auditing…' : 'Run Audit'}
                    </button>{' '}
                    <button onClick={() => edit(x)}>Edit</button>{' '}
                    <button onClick={() => del(x.id)}>Delete</button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!sites.length && <p>No websites yet. Add your first one above.</p>}
      </div>

      {res && <AuditView data={res} onReAudit={() => audit(res.audit.website_id)} />}
    </>
  );
}

export function AuditView({ data, onReAudit }) {
  const a = data.audit;
  const [opt, setOpt] = useState(a.ai_improvements || null);
  const [optimizing, setOptimizing] = useState(false);
  const [history, setHistory] = useState([]);
  const [showHistory, setShowHistory] = useState(false);

  const copy = (text, label) => {
    navigator.clipboard.writeText(text);
    toast.success(`Copied ${label} to clipboard!`);
  };

  const runOptimizer = async () => {
    setOptimizing(true);
    try {
      const res = await call(api.post(`/audits/${a.id}/optimize`));
      setOpt(res.improvements);
      toast.success('AI Content Improvements generated!');
      loadHistory();
    } catch (e) {
      toast.error(e.message);
    }
    setOptimizing(false);
  };

  const loadHistory = async () => {
    if (!a.website_id) return;
    try {
      const h = await call(api.get(`/websites/${a.website_id}/optimization-history`));
      setHistory(h);
    } catch {
      // Graceful fallback
    }
  };

  useEffect(() => {
    loadHistory();
  }, [a.id]);

  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h3 style={{ margin: '0 0 4px' }}>
            Audit Score: {a.overall_score}/100{' '}
            {data.score_change != null && (
              <span style={{ fontSize: '0.9rem', color: data.score_change >= 0 ? '#166534' : '#dc2626' }}>
                ({data.score_change >= 0 ? `+${data.score_change}` : data.score_change} vs previous)
              </span>
            )}
          </h3>
          <small style={{ color: '#6b7280' }}>Measured Technical SEO Health (Not a search rank)</small>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {onReAudit && (
            <button onClick={onReAudit}>Re-Run Audit</button>
          )}
          <button
            style={{ background: '#4f46e5', color: '#fff', fontWeight: 600 }}
            disabled={optimizing}
            onClick={runOptimizer}
          >
            {optimizing ? 'Generating AI Improvements…' : opt ? 'Regenerate AI Content' : 'Generate AI SEO Improvements'}
          </button>
        </div>
      </div>

      <p style={{ marginTop: 12 }}>
        {Object.entries(a.category_scores)
          .map(([k, v]) => `${k}: ${v ?? 'n/a'}`)
          .join(' · ')}
      </p>

      {/* Identified Issues */}
      {data.issues.length > 0 && (
        <div style={{ marginTop: 12, borderTop: '1px solid #f1f5f9', paddingTop: 8 }}>
          <h4>Detected On-Page Issues ({data.issues.length})</h4>
          {data.issues.map((i, k) => (
            <p key={k} style={{ margin: '4px 0', fontSize: '0.9rem' }}>
              <span
                style={{
                  padding: '2px 6px',
                  borderRadius: 4,
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  marginRight: 6,
                  background: i.severity === 'critical' ? '#fee2e2' : i.severity === 'high' ? '#ffedd5' : '#fef9c3',
                  color: i.severity === 'critical' ? '#991b1b' : i.severity === 'high' ? '#9a3412' : '#854d0e'
                }}
              >
                {i.severity.toUpperCase()}
              </span>
              <b>{i.title}</b> – {i.recommendation}
            </p>
          ))}
        </div>
      )}

      {/* AI SEO CONTENT STUDIO */}
      {opt && (
        <div style={{ marginTop: 24, borderTop: '2px solid #6366f1', paddingTop: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ color: '#4338ca', margin: 0 }}>AI-Powered SEO Content Studio</h3>
            <span style={{ fontSize: '0.8rem', color: '#4b5563', background: '#e0e7ff', padding: '3px 8px', borderRadius: 4 }}>
              Powered by Google Gemini (Grounded in Real Page Data)
            </span>
          </div>

          {/* Before & After Summary */}
          {opt.before_after_summary && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, margin: '14px 0', background: '#f8fafc', padding: 12, borderRadius: 6 }}>
              <div>
                <b style={{ color: '#b91c1c' }}>Current Weaknesses:</b>
                <ul style={{ margin: '6px 0 0', paddingLeft: 20, fontSize: '0.85rem' }}>
                  {opt.before_after_summary.current_weaknesses?.map((w, i) => <li key={i}>{w}</li>)}
                </ul>
              </div>
              <div>
                <b style={{ color: '#15803d' }}>What the AI Improvements Solve:</b>
                <ul style={{ margin: '6px 0 0', paddingLeft: 20, fontSize: '0.85rem' }}>
                  {opt.before_after_summary.improved_strengths?.map((s, i) => <li key={i}>{s}</li>)}
                </ul>
              </div>
            </div>
          )}

          {/* 1. AI SEO Title Generator */}
          <div style={{ marginTop: 16, background: '#fff', border: '1px solid #e2e8f0', borderRadius: 6, padding: 14 }}>
            <h4 style={{ margin: '0 0 8px', color: '#1e293b' }}>1. AI SEO Title Generator</h4>
            <div style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: 8 }}>
              <b>Current Title:</b> "{data.page_context?.title || 'None'}" ({data.page_context?.title?.length || 0} characters)
            </div>
            
            {opt.titles?.map((t, idx) => (
              <div
                key={idx}
                style={{
                  border: t.is_recommended ? '2px solid #10b981' : '1px solid #e2e8f0',
                  borderRadius: 6,
                  padding: 10,
                  marginBottom: 8,
                  background: t.is_recommended ? '#f0fdf4' : '#fafafa'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <b style={{ fontSize: '0.95rem' }}>
                    {t.title}{' '}
                    {t.is_recommended && (
                      <span style={{ background: '#10b981', color: '#fff', fontSize: '0.7rem', padding: '2px 6px', borderRadius: 4, marginLeft: 6 }}>
                        RECOMMENDED
                      </span>
                    )}
                  </b>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <small style={{ color: '#64748b' }}>{t.char_count} chars</small>
                    <button onClick={() => copy(t.title, 'Title')}>Copy Title</button>
                  </div>
                </div>
                <small style={{ color: '#475569', display: 'block', marginTop: 4 }}>
                  <b>Why it's better:</b> {t.why_better}
                </small>
              </div>
            ))}
          </div>

          {/* 2. AI Meta Description Generator */}
          <div style={{ marginTop: 16, background: '#fff', border: '1px solid #e2e8f0', borderRadius: 6, padding: 14 }}>
            <h4 style={{ margin: '0 0 8px', color: '#1e293b' }}>2. AI Meta Description Generator</h4>
            <div style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: 8 }}>
              <b>Current Description:</b> "{data.page_context?.description || 'None'}" ({data.page_context?.description?.length || 0} characters)
            </div>

            {opt.descriptions?.map((d, idx) => (
              <div key={idx} style={{ border: '1px solid #e2e8f0', borderRadius: 6, padding: 10, marginBottom: 8, background: '#fafafa' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <p style={{ margin: 0, fontSize: '0.9rem', flex: 1, paddingRight: 10 }}>"{d.description}"</p>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center', whiteSpace: 'nowrap' }}>
                    <small style={{ color: '#64748b' }}>{d.char_count} chars</small>
                    <button onClick={() => copy(d.description, 'Meta Description')}>Copy Description</button>
                  </div>
                </div>
                <div style={{ marginTop: 6, fontSize: '0.8rem', color: '#475569' }}>
                  <b>Keywords:</b> {d.keywords_used?.join(', ')} · <b>Why it's better:</b> {d.why_better}
                </div>
              </div>
            ))}
          </div>

          {/* 3. Heading Structure Optimizer */}
          {opt.headings && (
            <div style={{ marginTop: 16, background: '#fff', border: '1px solid #e2e8f0', borderRadius: 6, padding: 14 }}>
              <h4 style={{ margin: '0 0 8px', color: '#1e293b' }}>3. Heading Structure & H1/H2 Optimizer</h4>
              
              <div style={{ background: '#f8fafc', padding: 10, borderRadius: 6, marginBottom: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#6366f1' }}>OPTIMIZED H1 TAG:</span>
                    <h4 style={{ margin: '2px 0 0', color: '#0f172a' }}>{opt.headings.suggested_h1}</h4>
                  </div>
                  <button onClick={() => copy(opt.headings.suggested_h1, 'H1 Heading')}>Copy H1</button>
                </div>
                <small style={{ color: '#64748b', marginTop: 4, display: 'block' }}>
                  <b>H1 Purpose:</b> {opt.headings.h1_rationale}
                </small>
              </div>

              <b style={{ fontSize: '0.85rem', color: '#334155' }}>Recommended Logical H2 Subheadings:</b>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8, marginTop: 6 }}>
                {opt.headings.suggested_h2s?.map((h, i) => (
                  <div key={i} style={{ border: '1px solid #e2e8f0', borderRadius: 4, padding: 8, background: '#fff' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <b>H2: {h.heading}</b>
                      <button style={{ padding: '2px 6px', fontSize: '0.75rem' }} onClick={() => copy(h.heading, 'H2')}>Copy</button>
                    </div>
                    <small style={{ color: '#64748b', display: 'block', marginTop: 2 }}>{h.purpose}</small>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 4. AI Content Expansion */}
          {opt.content_expansion && (
            <div style={{ marginTop: 16, background: '#fff', border: '1px solid #e2e8f0', borderRadius: 6, padding: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h4 style={{ margin: 0, color: '#1e293b' }}>4. Content Expansion (Thin Content Fix)</h4>
                <button onClick={() => copy(opt.content_expansion.improved_copy, 'Expanded Copy')}>Copy Expanded Section</button>
              </div>
              <p style={{ fontSize: '0.85rem', color: '#475569', margin: '6px 0 10px' }}>
                <b>Target Topic:</b> {opt.content_expansion.target_topic} · <b>Improvement Rationale:</b> {opt.content_expansion.what_changed}
              </p>
              <div style={{ background: '#f8fafc', borderLeft: '4px solid #6366f1', padding: 12, borderRadius: 4, fontSize: '0.9rem', lineHeight: 1.5 }}>
                {opt.content_expansion.improved_copy}
              </div>
            </div>
          )}

          {/* 5. Image Alt Text Suggestions */}
          {opt.image_alts?.length > 0 && (
            <div style={{ marginTop: 16, background: '#fff', border: '1px solid #e2e8f0', borderRadius: 6, padding: 14 }}>
              <h4 style={{ margin: '0 0 8px', color: '#1e293b' }}>5. Image Alt Text Fixes (Accessibility & Image SEO)</h4>
              <table>
                <thead>
                  <tr>
                    <th>Image Source / File</th>
                    <th>Suggested Alt Text</th>
                    <th>Context Rationale</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {opt.image_alts.map((img, i) => (
                    <tr key={i}>
                      <td><code style={{ fontSize: '0.8rem' }}>{img.image_src}</code></td>
                      <td><b>{img.suggested_alt}</b></td>
                      <td><small>{img.context_rationale}</small></td>
                      <td><button onClick={() => copy(img.suggested_alt, 'Alt Text')}>Copy</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* 6. Keyword Placement Blueprint */}
          {opt.keyword_blueprint?.length > 0 && (
            <div style={{ marginTop: 16, background: '#fff', border: '1px solid #e2e8f0', borderRadius: 6, padding: 14 }}>
              <h4 style={{ margin: '0 0 8px', color: '#1e293b' }}>6. Strategic Keyword Placement Blueprint</h4>
              <table>
                <thead>
                  <tr>
                    <th>Keyword</th>
                    <th>Current Status</th>
                    <th>Recommended Natural Placement</th>
                  </tr>
                </thead>
                <tbody>
                  {opt.keyword_blueprint.map((kw, i) => (
                    <tr key={i}>
                      <td><b>{kw.keyword}</b></td>
                      <td>
                        <span style={{
                          padding: '2px 6px',
                          borderRadius: 4,
                          fontSize: '0.75rem',
                          background: kw.current_status === 'optimal' ? '#dcfce7' : '#fee2e2',
                          color: kw.current_status === 'optimal' ? '#166534' : '#991b1b'
                        }}>
                          {kw.current_status?.toUpperCase()}
                        </span>
                      </td>
                      <td>{kw.recommended_placement}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Direct Updates Safe Notice */}
          <div style={{ marginTop: 16, background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 6, padding: 12 }}>
            <b style={{ color: '#1e40af' }}>Applying Changes Safely:</b>
            <p style={{ margin: '4px 0 0', fontSize: '0.85rem', color: '#1e3a8a' }}>
              SEO-Vist never directly alters external website source code without verified CMS credentials (e.g. WordPress or Shopify admin integration). Use the copy buttons above to paste your improved content into your CMS or HTML template, then click <b>"Re-Run Audit"</b> to verify your score improvement!
            </p>
          </div>
        </div>
      )}

      {/* Optimization History Toggle */}
      {history.length > 0 && (
        <div style={{ marginTop: 20, borderTop: '1px solid #e2e8f0', paddingTop: 12 }}>
          <button onClick={() => setShowHistory(!showHistory)}>
            {showHistory ? 'Hide Optimization History' : `View Optimization History (${history.length})`}
          </button>
          
          {showHistory && (
            <div style={{ marginTop: 10 }}>
              {history.map(h => (
                <div key={h.id} style={{ borderBottom: '1px solid #f1f5f9', padding: '8px 0', fontSize: '0.85rem' }}>
                  <b>Generated on:</b> {new Date(h.created_at).toLocaleString()} · <b>Audit Score:</b> {h.overall_score}/100
                  <button style={{ marginLeft: 10, padding: '2px 8px' }} onClick={() => setOpt(h.improvements)}>
                    Load This Version
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function Audit() {
  const { sites, sid, setSid, reload } = useSites();
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setBusy(true);
    try {
      const d = await call(api.post(`/websites/${sid}/audit`));
      setRes(d);
      toast.success('Audit stored');
      reload();
    } catch (e) {
      toast.error(e.message);
    }
    setBusy(false);
  };

  return (
    <>
      <div className="card">
        <SiteSelect sites={sites} sid={sid} setSid={setSid} />
        <button disabled={!sid || busy} onClick={run}>
          {busy ? 'Auditing…' : 'Start SEO Audit'}
        </button>
        <p>
          <small>Single-page analysis of the URL. JavaScript-rendered content is not executed.</small>
        </p>
      </div>
      {res && <AuditView data={res} onReAudit={run} />}
    </>
  );
}
