import React, { useState } from 'react';
import toast from 'react-hot-toast';
import {
  Mail,
  Lock,
  User,
  Eye,
  EyeOff,
  ShieldCheck,
  ArrowRight
} from 'lucide-react';
import api, { call } from '../services/api.js';

/**
 * Custom SEOVISTA Logo combining a magnifying glass and an upward SEO growth graph
 * with purple (#6957E8) and cyan (#22D3EE) accents.
 */
function SeovistaLogo({ size = 46 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="seovistaLogoBg" x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#6957E8" />
          <stop offset="100%" stopColor="#4F46E5" />
        </linearGradient>
        <linearGradient id="seovistaCyanAccent" x1="14" y1="28" x2="30" y2="14" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#22D3EE" />
          <stop offset="100%" stopColor="#A5F3FC" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="44" height="44" rx="13" fill="url(#seovistaLogoBg)" />
      {/* Magnifying Glass Lens */}
      <circle cx="22" cy="21" r="10.5" stroke="#FFFFFF" strokeWidth="2.3" fill="rgba(255,255,255,0.08)" />
      {/* Magnifying Glass Handle */}
      <path d="M29.8 28.8L36.2 35.2" stroke="#22D3EE" strokeWidth="3.2" strokeLinecap="round" />
      {/* Upward SEO Growth Graph inside Lens */}
      <path
        d="M15.8 24.5L19.6 20.8L22.5 22.8L27.2 16.8"
        stroke="url(#seovistaCyanAccent)"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M24.4 16.6H27.4V19.6"
        stroke="#22D3EE"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function AuthPage() {
  const remembered = localStorage.getItem('seovista_remember_email') || '';
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ name: '', email: remembered, password: '' });
  const [rememberMe, setRememberMe] = useState(!!remembered);
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const switchMode = (next) => {
    setMode(next);
    setErrorMsg('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    const email = form.email.trim();
    if (!/\S+@\S+\.\S+/.test(email)) {
      return setErrorMsg('Please enter a valid email address.');
    }
    if ((form.password || '').length < 8) {
      return setErrorMsg('Password must be at least 8 characters.');
    }
    if (mode === 'register' && !form.name.trim()) {
      return setErrorMsg('Please enter your full name.');
    }

    setBusy(true);
    try {
      const payload =
        mode === 'login'
          ? { email, password: form.password }
          : { name: form.name.trim(), email, password: form.password };

      const data = await call(api.post('/auth/' + (mode === 'login' ? 'login' : 'register'), payload));

      if (rememberMe) {
        localStorage.setItem('seovista_remember_email', email);
      } else {
        localStorage.removeItem('seovista_remember_email');
      }

      localStorage.setItem('token', data.token);
      toast.success(mode === 'login' ? 'Welcome back to SEOVISTA' : 'Account created successfully');
      location.reload();
    } catch (err) {
      const msg = err.message || 'Authentication failed';
      setErrorMsg(msg);
      toast.error(msg);
      setBusy(false);
    }
  };

  return (
    <div className="auth-page">
      {/* Very Faint Abstract SEO Growth Wave Watermark */}
      <svg
        className="auth-bg-pattern"
        viewBox="0 0 1440 900"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="softWaveGrad" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#6957E8" stopOpacity="0.08" />
            <stop offset="50%" stopColor="#3B82F6" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#22D3EE" stopOpacity="0.08" />
          </linearGradient>
        </defs>
        <path
          d="M0 760 C 320 710, 560 560, 860 520 C 1120 485, 1280 320, 1440 240 L 1440 900 L 0 900 Z"
          fill="url(#softWaveGrad)"
        />
        <path
          d="M0 720 C 340 660, 590 520, 880 480 C 1140 445, 1290 290, 1440 210"
          fill="none"
          stroke="rgba(105, 87, 232, 0.12)"
          strokeWidth="2"
        />
        <circle cx="880" cy="480" r="4" fill="rgba(105, 87, 232, 0.22)" />
        <circle cx="1185" cy="340" r="4" fill="rgba(34, 211, 238, 0.28)" />
      </svg>

      {/* Centered White SaaS Authentication Card */}
      <main className="auth-card-wrap">
        <div className="auth-white-card">
          {/* Logo & Heading */}
          <div style={{ textAlign: 'center', marginBottom: 26 }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 11, marginBottom: 18 }}>
              <SeovistaLogo size={42} />
              <div style={{ textAlign: 'left' }}>
                <div style={{ fontSize: '1.18rem', fontWeight: 800, letterSpacing: '-0.025em', color: '#0F172A', lineHeight: 1.1 }}>
                  SEOVISTA
                </div>
                <div style={{ fontSize: '0.66rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#6957E8' }}>
                  SEO Analytics
                </div>
              </div>
            </div>

            <h1>{mode === 'login' ? 'Welcome Back!' : 'Create Account'}</h1>
            <p style={{ color: '#64748B', fontSize: '0.88rem', marginTop: 6 }}>
              {mode === 'login'
                ? 'Sign in to access your SEO workspace.'
                : 'Create your account to launch your SEO workspace.'}
            </p>
          </div>

          {/* Auth Form */}
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 15 }}>
            {mode === 'register' && (
              <div>
                <label className="form-label">Full Name</label>
                <div className="input-wrap">
                  <User size={16} className="input-icon" />
                  <input
                    required
                    type="text"
                    placeholder="Alex Morgan"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="input-with-icon"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="form-label">Email address</label>
              <div className="input-wrap">
                <Mail size={16} className="input-icon" />
                <input
                  required
                  type="email"
                  autoComplete="email"
                  placeholder="you@company.com"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="input-with-icon"
                />
              </div>
            </div>

            <div>
              <label className="form-label">Password</label>
              <div className="input-wrap">
                <Lock size={16} className="input-icon" />
                <input
                  required
                  type={showPw ? 'text' : 'password'}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  minLength={8}
                  placeholder="Minimum 8 characters"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  className="input-with-icon"
                  style={{ paddingRight: 42 }}
                />
                <button
                  type="button"
                  className="auth-pw-toggle"
                  onClick={() => setShowPw(!showPw)}
                  aria-label={showPw ? 'Hide password' : 'Show password'}
                >
                  {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {/* Remember Me */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: '0.82rem', color: '#475569', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  style={{ width: 15, height: 15, accentColor: '#6957E8', margin: 0, cursor: 'pointer' }}
                />
                <span>Remember Me</span>
              </label>
            </div>

            {errorMsg && (
              <div
                role="alert"
                style={{
                  background: '#FEF2F2',
                  border: '1px solid #FECACA',
                  color: '#B91C1C',
                  borderRadius: 10,
                  padding: '9px 12px',
                  fontSize: '0.82rem',
                  fontWeight: 500
                }}
              >
                {errorMsg}
              </div>
            )}

            <button type="submit" disabled={busy} className="auth-submit-btn">
              <span>{busy ? 'Please wait…' : mode === 'login' ? 'Sign In' : 'Create Account'}</span>
              {!busy && <ArrowRight size={16} />}
            </button>
          </form>

          {/* Bottom Create Account / Sign In Link */}
          <div
            style={{
              marginTop: 22,
              paddingTop: 18,
              borderTop: '1px solid #E2E8F0',
              textAlign: 'center',
              fontSize: '0.84rem',
              color: '#64748B'
            }}
          >
            {mode === 'login' ? "Don't have an account? " : 'Already have an account? '}
            <a
              href="#"
              style={{ color: '#4F46E5', fontWeight: 600 }}
              onClick={(e) => {
                e.preventDefault();
                switchMode(mode === 'login' ? 'register' : 'login');
              }}
            >
              {mode === 'login' ? 'Create Account' : 'Sign In'}
            </a>
          </div>
        </div>

        <div className="auth-footer-trust">
          <ShieldCheck size={14} color="#6957E8" />
          <span>Protected with encrypted JWT authentication</span>
        </div>
      </main>
    </div>
  );
}
