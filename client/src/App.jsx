import React, { useEffect, useState } from 'react';
import { Routes, Route, NavLink, Navigate, useNavigate, useLocation } from 'react-router-dom';
import toast from 'react-hot-toast';
import { BarChart, Bar, LineChart, Line, PieChart, Pie, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import api, { call } from './services/api.js';
import Competitors from './pages/Competitors.jsx';
import { Websites, Audit } from './pages/Sites.jsx';
import { BrokenLinks, Keywords, Issues, History, Improvement, Reports, Settings } from './pages/More.jsx';
import ChatWidget from './components/ChatWidget.jsx';

const NAV = [
  ['/', 'Dashboard'],
  ['/websites', 'My Websites'],
  ['/audit', 'SEO Audit'],
  ['/competitors', 'Competitor Analysis'],
  ['/links', 'Broken Link Checker'],
  ['/keywords', 'Keyword Manager'],
  ['/issues', 'SEO Issues'],
  ['/history', 'Audit History'],
  ['/improvement', 'Improvement Tracking'],
  ['/reports', 'Reports'],
  ['/settings', 'Settings']
];

function Login() {
  const [m, setM] = useState('login');
  const [f, setF] = useState({ name: '', email: '', password: '' });

  const go = async (e) => {
    e.preventDefault();
    try {
      const d = await call(api.post('/auth/' + (m === 'login' ? 'login' : 'register'), f));
      localStorage.setItem('token', d.token);
      location.reload();
    } catch (x) {
      toast.error(x.message);
    }
  };

  return (
    <div className="card" style={{ maxWidth: 400, margin: '12vh auto', padding: '32px 28px', boxShadow: 'var(--shadow-lg)' }}>
      <div style={{ textAlign: 'center', marginBottom: 24 }}>
        <h2 style={{ fontSize: '1.75rem', fontWeight: 800, margin: 0, color: 'var(--color-primary)' }}>SEOVISTA</h2>
        <small style={{ color: 'var(--color-text-muted)' }}>AI-Powered Search Engine Optimization Platform</small>
      </div>
      <form onSubmit={go} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {m === 'register' && (
          <input
            required
            placeholder="Full Name"
            value={f.name}
            onChange={(e) => setF({ ...f, name: e.target.value })}
          />
        )}
        <input
          required
          type="email"
          placeholder="Work Email"
          value={f.email}
          onChange={(e) => setF({ ...f, email: e.target.value })}
        />
        <input
          required
          type="password"
          minLength={8}
          placeholder="Password (8+ characters)"
          value={f.password}
          onChange={(e) => setF({ ...f, password: e.target.value })}
        />
        <button style={{ marginTop: 8, padding: '10px 14px' }}>
          {m === 'login' ? 'Sign In to SEOVISTA' : 'Create Free Account'}
        </button>
      </form>
      <p style={{ textAlign: 'center', marginTop: 18, fontSize: '0.85rem' }}>
        <a
          href="#"
          style={{ color: 'var(--color-primary)', textDecoration: 'none', fontWeight: 600 }}
          onClick={(e) => {
            e.preventDefault();
            setM(m === 'login' ? 'register' : 'login');
          }}
        >
          {m === 'login' ? "Don't have an account? Sign up" : 'Already registered? Sign in'}
        </a>
      </p>
    </div>
  );
}

function Dashboard() {
  const nav = useNavigate();
  const [d, setD] = useState(null);
  const [o, setO] = useState(null);

  useEffect(() => {
    Promise.all([call(api.get('/dashboard')), call(api.get('/dashboard/overview'))])
      .then(([a, b]) => {
        setD(a);
        setO(b);
      })
      .catch((e) => toast.error(e.message));
  }, []);

  if (!d || !o) return <div className="card">Loading Dashboard insights…</div>;

  const cats = {};
  o.latest_by_site.forEach((s) =>
    Object.entries(s.category_scores).forEach(([k, v]) => {
      if (v != null) {
        (cats[k] = cats[k] || []).push(v);
      }
    })
  );
  const catData = Object.entries(cats).map(([k, v]) => ({
    name: k,
    score: Math.round(v.reduce((a, b) => a + b, 0) / v.length)
  }));

  return (
    <>
      <div className="grid">
        {[
          ['Websites', d.websites, '/websites', 'View all registered domains'],
          ['SEO Audits', d.audits, '/audit', 'Manage & run audit reports'],
          ['Average Score', (d.avg_score ?? '–') + '/100', '/improvement', 'Track technical score growth'],
          ['Detected Issues', d.issues, '/issues', 'Review prioritized recommendations'],
          ['Resolved Issues', d.resolved, '/issues', 'View completed optimizations'],
          ['Tracked Competitors', o.saved_competitors, '/competitors', 'Benchmark search rival performance']
        ].map(([k, v, path, hint]) => (
          <div
            className="stat-card clickable-card"
            key={k}
            onClick={() => nav(path)}
            title={`Click to view ${k}`}
            style={{ cursor: 'pointer' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div className="stat-label">{k}</div>
              <span className="stat-card-arrow">→</span>
            </div>
            <div className="stat-value">{v}</div>
            <small style={{ color: 'var(--color-text-muted)', fontSize: '0.75rem', marginTop: 4 }}>{hint}</small>
          </div>
        ))}
      </div>

      <div className="card" style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <b style={{ marginRight: 8, fontSize: '0.9rem' }}>Quick Actions:</b>
        {[
          ['Add Website', '/websites'],
          ['Start Audit', '/audit'],
          ['Competitor Discovery', '/competitors'],
          ['Check Links', '/links'],
          ['Download Report', '/reports']
        ].map(([t, p]) => (
          <button key={p} className="btn-secondary" onClick={() => nav(p)}>
            {t}
          </button>
        ))}
      </div>

      {d.websites === 0 && (
        <div className="card" style={{ textAlign: 'center', padding: '36px 20px' }}>
          <h3>Welcome to SEOVISTA!</h3>
          <p style={{ color: 'var(--color-text-muted)', maxWidth: 500, margin: '8px auto 16px' }}>
            Get started by adding your primary website under <b>My Websites</b>. Once added, you can run automated SEO audits, generate AI content enhancements, and benchmark against Google search competitors.
          </p>
          <button onClick={() => nav('/websites')}>Add Your First Website</button>
        </div>
      )}

      {o.trend.length > 0 && (
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))' }}>
          <div className="card" style={{ height: 280 }}>
            <b>Score History Trend</b>
            <ResponsiveContainer>
              <LineChart data={o.trend.map((t) => ({ d: new Date(t.created_at).toLocaleDateString(), score: t.overall_score }))}>
                <XAxis dataKey="d" />
                <YAxis domain={[0, 100]} />
                <Tooltip />
                <Line dataKey="score" stroke="#6366f1" strokeWidth={2} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="card" style={{ height: 280 }}>
            <b>Issues by Severity</b>
            <ResponsiveContainer>
              <PieChart>
                <Pie data={o.severity} dataKey="value" nameKey="name" fill="#6366f1" label />
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <div className="card" style={{ height: 280 }}>
            <b>Category Performance</b>
            <ResponsiveContainer>
              <BarChart data={catData}>
                <XAxis dataKey="name" />
                <YAxis domain={[0, 100]} />
                <Tooltip />
                <Bar dataKey="score" fill="#818cf8" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="card" style={{ height: 280 }}>
            <b>Website Comparison</b>
            <ResponsiveContainer>
              <BarChart data={o.latest_by_site.map((s) => ({ name: s.name, score: s.overall_score }))}>
                <XAxis dataKey="name" />
                <YAxis domain={[0, 100]} />
                <Tooltip />
                <Bar dataKey="score" fill="#6366f1" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16 }}>
        <div className="card">
          <b>Recent Audits</b>
          <table>
            <thead>
              <tr>
                <th>Site Name</th>
                <th>Score</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              {o.recent_audits.map((a) => (
                <tr key={a.id}>
                  <td><b>{a.name}</b></td>
                  <td><b>{a.overall_score}</b>/100</td>
                  <td>{new Date(a.created_at).toLocaleDateString()}</td>
                </tr>
              ))}
              {!o.recent_audits.length && <tr><td colSpan="3">No audits run yet.</td></tr>}
            </tbody>
          </table>
        </div>

        <div className="card">
          <b>Recent Issues</b>
          <table>
            <thead>
              <tr>
                <th>Title</th>
                <th>Severity</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {o.recent_issues.map((i) => (
                <tr key={i.id}>
                  <td>{i.title}</td>
                  <td>
                    <span style={{
                      padding: '2px 6px',
                      borderRadius: 4,
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      background: i.severity === 'critical' ? '#fee2e2' : i.severity === 'high' ? '#ffedd5' : '#fef9c3',
                      color: i.severity === 'critical' ? '#991b1b' : i.severity === 'high' ? '#9a3412' : '#854d0e'
                    }}>
                      {i.severity.toUpperCase()}
                    </span>
                  </td>
                  <td>{i.status}</td>
                </tr>
              ))}
              {!o.recent_issues.length && <tr><td colSpan="3">No open issues detected.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

export default function App() {
  const loc = useLocation();
  const [user, setUser] = useState(null);
  const [menu, setMenu] = useState(false);
  const [websites, setWebsites] = useState([]);
  const authed = !!localStorage.getItem('token');

  useEffect(() => {
    if (authed) {
      call(api.get('/profile'))
        .then(setUser)
        .catch(() => {
          localStorage.removeItem('token');
          location.reload();
        });
      call(api.get('/websites'))
        .then(setWebsites)
        .catch(() => {});
    }
  }, [authed]);

  if (!authed) {
    return (
      <Routes>
        <Route path="*" element={<Login />} />
      </Routes>
    );
  }

  const title = (NAV.find((n) => n[0] === loc.pathname) || NAV[0])[1];
  const out = () => {
    localStorage.removeItem('token');
    location.href = '/';
  };

  return (
    <>
      {/* Sidebar Navigation */}
      <nav className={'side' + (menu ? ' open' : '')}>
        <div className="side-brand">
          <div className="side-logo">
            <span>⚡</span> SEOVISTA
          </div>
        </div>
        <div className="side-nav-links">
          {NAV.map(([p, t]) => (
            <NavLink
              key={p}
              to={p}
              end
              onClick={() => setMenu(false)}
              className={({ isActive }) => (isActive ? 'active' : '')}
            >
              {t}
            </NavLink>
          ))}
        </div>
      </nav>

      {/* Main Content View */}
      <main className="main">
        <header className="app-header">
          <div>
            <button className="burger" onClick={() => setMenu(!menu)}>
              Menu
            </button>
            <div className="app-header-breadcrumb">SEOVISTA / {title}</div>
            <h2>{title}</h2>
          </div>

          <div className="user-badge">
            <div className="user-pill">
              <span>👤</span>
              <span>{user?.name || user?.email}</span>
            </div>
            <button className="btn-secondary" onClick={out}>
              Sign out
            </button>
          </div>
        </header>

        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/websites" element={<Websites />} />
          <Route path="/audit" element={<Audit />} />
          <Route path="/competitors" element={<Competitors />} />
          <Route path="/links" element={<BrokenLinks />} />
          <Route path="/keywords" element={<Keywords />} />
          <Route path="/issues" element={<Issues />} />
          <Route path="/history" element={<History />} />
          <Route path="/improvement" element={<Improvement />} />
          <Route path="/reports" element={<Reports />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </main>

      {/* Floating Global AI SEO Assistant */}
      <ChatWidget
        activeWebsiteId={websites[0]?.id}
        websites={websites}
      />
    </>
  );
}
