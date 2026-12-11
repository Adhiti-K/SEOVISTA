import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import {
  Activity,
  Play,
  CheckCircle2,
  AlertTriangle,
  Clock,
  CalendarClock,
  ArrowUpRight,
  ArrowDownRight
} from 'lucide-react';
import api, { call } from '../services/api.js';
import { Favicon, StatusBadge, PageSkeleton, EmptyState } from '../components/ui.jsx';

export default function Monitoring() {
  const [data, setData] = useState({ websites: [], history: [] });
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState(null);
  const [runningId, setRunningId] = useState(null);
  const [filterSid, setFilterSid] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res = await call(api.get('/monitoring'));
      setData({ websites: res.websites || [], history: res.history || [] });
    } catch (e) {
      toast.error(e.message);
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const updateSetting = async (w, nextEnabled, nextFreq) => {
    setSavingId(w.id);
    try {
      await call(api.put(`/websites/${w.id}/monitoring`, { enabled: nextEnabled, frequency: nextFreq }));
      toast.success(`${w.name}: monitoring ${nextEnabled ? `enabled (${nextFreq})` : 'disabled'}`);
      await load();
    } catch (e) {
      toast.error(e.message);
    }
    setSavingId(null);
  };

  const runNow = async (w) => {
    setRunningId(w.id);
    try {
      const res = await call(api.post(`/websites/${w.id}/monitoring/run`));
      toast.success(res.history?.summary || 'Scheduled SEO check completed');
      await load();
    } catch (e) {
      toast.error(e.message);
    }
    setRunningId(null);
  };

  if (loading) return <PageSkeleton cards={2} />;

  const { websites, history } = data;
  const activeCount = websites.filter((w) => w.enabled).length;
  const totalResolved = history.reduce((sum, h) => sum + (Number(h.resolved_count) || 0), 0);
  const totalNew = history.reduce((sum, h) => sum + (Number(h.new_issues_count) || 0), 0);
  const filteredHistory = filterSid
    ? history.filter((h) => String(h.website_id) === String(filterSid))
    : history;

  return (
    <>
      <div className="kpi-grid">
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Active Monitors</span>
            <div className="stat-icon" style={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}>
              <CalendarClock size={17} />
            </div>
          </div>
          <div className="stat-value">{activeCount}</div>
          <div className="stat-foot">Out of {websites.length} tracked websites</div>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Monitoring Runs</span>
            <div className="stat-icon" style={{ background: 'var(--blue-soft)', color: 'var(--blue)' }}>
              <Activity size={17} />
            </div>
          </div>
          <div className="stat-value">{history.length}</div>
          <div className="stat-foot">Background & manual checks</div>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Issues Auto-Resolved</span>
            <div className="stat-icon" style={{ background: 'var(--success-bg)', color: 'var(--success-text)' }}>
              <CheckCircle2 size={17} />
            </div>
          </div>
          <div className="stat-value" style={{ color: 'var(--success-text)' }}>{totalResolved}</div>
          <div className="stat-foot">Confirmed fixed on re-scan</div>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">New Issues Caught</span>
            <div className="stat-icon" style={{ background: 'var(--warning-bg)', color: 'var(--warning-text)' }}>
              <AlertTriangle size={17} />
            </div>
          </div>
          <div className="stat-value" style={{ color: 'var(--warning-text)' }}>{totalNew}</div>
          <div className="stat-foot">Added to Issue Management</div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <h3>Automated Monitoring Schedules</h3>
            <p className="card-subtitle">
              Enable daily or weekly scheduled crawls. Every check compares against the previous audit and auto-updates SEO Issues.
            </p>
          </div>
        </div>

        {!websites.length ? (
          <EmptyState
            icon={Activity}
            title="No websites configured"
            description="Add a website under My Websites first to configure scheduled SEO monitoring."
          />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Website</th>
                  <th>Latest Score</th>
                  <th>Monitoring</th>
                  <th>Frequency</th>
                  <th>Last / Next Run</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {websites.map((w) => (
                  <tr key={w.id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <Favicon url={w.url} size={18} />
                        <div>
                          <b>{w.name}</b>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{w.url}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className="badge badge-neutral">
                        {w.latest_score != null ? `${w.latest_score}/100` : 'No Audit'}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        disabled={savingId === w.id}
                        className={w.enabled ? 'btn-sm' : 'btn-secondary btn-sm'}
                        onClick={() => updateSetting(w, !w.enabled, w.frequency || 'weekly')}
                      >
                        {w.enabled ? 'Enabled' : 'Disabled'}
                      </button>
                    </td>
                    <td>
                      <select
                        value={w.frequency || 'weekly'}
                        disabled={savingId === w.id}
                        onChange={(e) => updateSetting(w, w.enabled, e.target.value)}
                        style={{ padding: '5px 8px', fontSize: '0.8rem' }}
                      >
                        <option value="daily">Daily</option>
                        <option value="weekly">Weekly</option>
                      </select>
                    </td>
                    <td style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      <div>Last: {w.last_run_at ? new Date(w.last_run_at).toLocaleString() : 'Never'}</div>
                      <div>Next: {w.enabled && w.next_run_at ? new Date(w.next_run_at).toLocaleString() : 'Paused'}</div>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        type="button"
                        className="btn-sm"
                        disabled={runningId === w.id}
                        onClick={() => runNow(w)}
                      >
                        <Play size={12} /> {runningId === w.id ? 'Checking…' : 'Run Check Now'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <h3>Monitoring Audit Diff History ({filteredHistory.length})</h3>
            <p className="card-subtitle">Audit-over-audit score movement, newly detected problems, and automatically resolved fixes.</p>
          </div>
          {websites.length > 0 && (
            <select value={filterSid} onChange={(e) => setFilterSid(e.target.value)}>
              <option value="">All Websites</option>
              {websites.map((w) => (
                <option key={w.id} value={w.id}>{w.name}</option>
              ))}
            </select>
          )}
        </div>

        {!filteredHistory.length ? (
          <EmptyState
            icon={Clock}
            title="No monitoring history yet"
            description="Run a manual check above or wait for the scheduled worker interval to record audit diffs."
          />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {filteredHistory.map((h) => (
              <div key={h.id} className="card-subtle">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                  <div>
                    <b>{h.website_name}</b>
                    <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginLeft: 8 }}>
                      {new Date(h.created_at).toLocaleString()}
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <StatusBadge value={h.status === 'completed' ? 'pass' : 'fail'} />
                    {h.score_after != null && (
                      <span className="badge badge-info">
                        Score: {h.score_before != null ? `${h.score_before} → ` : ''}{h.score_after}/100
                      </span>
                    )}
                    {h.score_change != null && h.score_change !== 0 && (
                      <span className={`badge ${h.score_change > 0 ? 'badge-success' : 'badge-danger'}`}>
                        {h.score_change > 0 ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
                        {h.score_change > 0 ? `+${h.score_change}` : h.score_change} pts
                      </span>
                    )}
                    <span className="badge badge-warning">+{h.new_issues_count || 0} New</span>
                    <span className="badge badge-success">-{h.resolved_count || 0} Resolved</span>
                  </div>
                </div>
                <p style={{ fontSize: '0.84rem', marginTop: 8 }}>{h.summary}</p>
                {Array.isArray(h.new_issues) && h.new_issues.length > 0 && (
                  <div style={{ fontSize: '0.76rem', color: 'var(--warning-text)', marginTop: 6 }}>
                    Newly detected: {h.new_issues.join(', ')}
                  </div>
                )}
                {Array.isArray(h.resolved_issues) && h.resolved_issues.length > 0 && (
                  <div style={{ fontSize: '0.76rem', color: 'var(--success-text)', marginTop: 4 }}>
                    Resolved: {h.resolved_issues.join(', ')}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
