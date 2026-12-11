import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Sparkles,
  Globe,
  AlertTriangle,
  SearchCheck,
  Users,
  FileBarChart2,
  ArrowUpRight
} from 'lucide-react';
import api, { call } from '../services/api.js';
import { ChatWorkspace } from '../components/ChatWidget.jsx';
import { useSites } from './Sites.jsx';
import { ScoreRing, Favicon } from '../components/ui.jsx';

export default function Assistant() {
  const navigate = useNavigate();
  const { sites, sid } = useSites();
  const [issuesCount, setIssuesCount] = useState(0);

  useEffect(() => {
    call(api.get('/issues'))
      .then((list) => setIssuesCount(list.filter((i) => i.status !== 'resolved').length))
      .catch(() => {});
  }, []);

  const primarySite = sites.find((s) => String(s.id) === String(sid)) || sites[0];

  return (
    <div className="assistant-layout">
      {/* Left Context & Capabilities Panel */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="card" style={{ marginBottom: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
            <div className="stat-icon" style={{ background: 'var(--cyan-soft)', color: 'var(--cyan)' }}>
              <Sparkles size={17} />
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.94rem', color: 'var(--text-strong)' }}>AI SEO Co-Pilot</div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Grounded in live audit data</div>
            </div>
          </div>

          {primarySite ? (
            <div className="card-subtle" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                  <Favicon url={primarySite.url} size={18} />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: '0.86rem', color: 'var(--text-strong)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {primarySite.name}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {primarySite.url}
                    </div>
                  </div>
                </div>
                <ScoreRing score={primarySite.latest_score} size={50} stroke={4} label="" />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, paddingTop: 8, borderTop: '1px solid var(--border)' }}>
                <div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Properties</div>
                  <b className="tabular-nums" style={{ fontSize: '0.95rem' }}>{sites.length}</b>
                </div>
                <div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Open Issues</div>
                  <b className="tabular-nums" style={{ fontSize: '0.95rem', color: issuesCount > 0 ? 'var(--warning-text)' : 'var(--success-text)' }}>
                    {issuesCount}
                  </b>
                </div>
              </div>
            </div>
          ) : (
            <div className="card-subtle" style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              Add a website to ground Gemini responses in real audit metrics.
            </div>
          )}
        </div>

        <div className="card" style={{ marginBottom: 0 }}>
          <div style={{ fontWeight: 700, fontSize: '0.85rem', marginBottom: 10, color: 'var(--text-strong)' }}>
            Quick Module Shortcuts
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {[
              { label: 'Run SEO Audit', path: '/audit', icon: SearchCheck },
              { label: 'Inspect Open Issues', path: '/issues', icon: AlertTriangle },
              { label: 'Competitor Benchmark', path: '/competitors', icon: Users },
              { label: 'Download PDF Report', path: '/reports', icon: FileBarChart2 },
              { label: 'Manage Websites', path: '/websites', icon: Globe }
            ].map((item) => (
              <button
                key={item.path}
                type="button"
                className="dropdown-item"
                style={{ justifyContent: 'space-between', border: '1px solid var(--border)', borderRadius: 'var(--radius-xs)' }}
                onClick={() => navigate(item.path)}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <item.icon size={14} color="var(--cyan)" />
                  <span>{item.label}</span>
                </span>
                <ArrowUpRight size={13} color="var(--text-muted)" />
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Right Interactive Chat Workspace */}
      <ChatWorkspace
        websites={sites}
        activeWebsiteId={sid || sites[0]?.id}
        variant="page"
      />
    </div>
  );
}
