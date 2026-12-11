import React, { useState, useEffect } from 'react';
import {
  Globe,
  X,
  Copy,
  Check,
  AlertTriangle,
  Info,
  AlertCircle,
  CheckCircle2
} from 'lucide-react';
import toast from 'react-hot-toast';

export function getScoreColor(score) {
  if (score == null || Number.isNaN(Number(score))) return 'var(--text-subtle)';
  if (score >= 80) return 'var(--cyan)';
  if (score >= 50) return 'var(--warning)';
  return 'var(--danger)';
}

export function getScoreHealth(score) {
  if (score == null) return { label: 'Not Audited', cls: 'badge-neutral' };
  if (score >= 80) return { label: 'Healthy', cls: 'badge-success' };
  if (score >= 50) return { label: 'Needs Attention', cls: 'badge-warning' };
  return { label: 'Critical Issues', cls: 'badge-danger' };
}

export function ScoreRing({ score, size = 104, stroke = 8, label = 'SEO Score' }) {
  const num = score == null ? 0 : Math.max(0, Math.min(100, Number(score)));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const offset = score == null ? c : c - (num / 100) * c;
  const color = getScoreColor(score);

  return (
    <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--surface-2)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeDasharray={c}
          strokeDashoffset={offset}
          strokeLinecap="round"
          style={{ transition: 'stroke-dashoffset 0.55s cubic-bezier(0.16, 1, 0.3, 1)' }}
        />
      </svg>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center'
        }}
      >
        <span
          className="tabular-nums"
          style={{
            fontSize: size >= 110 ? '1.85rem' : size >= 80 ? '1.35rem' : '1rem',
            fontWeight: 800,
            color: 'var(--text-strong)',
            lineHeight: 1
          }}
        >
          {score ?? '–'}
        </span>
        {label && (
          <span
            style={{
              fontSize: size >= 110 ? '0.72rem' : '0.62rem',
              fontWeight: 600,
              color: 'var(--text-muted)',
              marginTop: 3
            }}
          >
            {label}
          </span>
        )}
      </div>
    </div>
  );
}

export function StatusBadge({ value }) {
  const v = String(value || '').toLowerCase();
  const map = {
    critical: { cls: 'badge-danger', label: 'Critical' },
    high: { cls: 'badge-warning', label: 'High' },
    medium: { cls: 'badge-info', label: 'Medium' },
    low: { cls: 'badge-neutral', label: 'Low' },
    pass: { cls: 'badge-success', label: 'Pass' },
    working: { cls: 'badge-success', label: 'Working' },
    resolved: { cls: 'badge-success', label: 'Resolved' },
    optimal: { cls: 'badge-success', label: 'Optimal' },
    warn: { cls: 'badge-warning', label: 'Warning' },
    in_progress: { cls: 'badge-warning', label: 'In Progress' },
    redirected: { cls: 'badge-info', label: 'Redirected' },
    fail: { cls: 'badge-danger', label: 'Failed' },
    confirmed_broken: { cls: 'badge-danger', label: 'Broken' },
    server_error: { cls: 'badge-danger', label: 'Server Error' },
    open: { cls: 'badge-danger', label: 'Open' },
    blocked: { cls: 'badge-warning', label: 'Blocked' },
    timeout: { cls: 'badge-warning', label: 'Timeout' },
    unverified: { cls: 'badge-neutral', label: 'Unverified' },
    na: { cls: 'badge-neutral', label: 'Not Tested' },
    not_tested: { cls: 'badge-neutral', label: 'Not Tested' },
    'complete audit': { cls: 'badge-success', label: 'Complete Audit' },
    'partial audit': { cls: 'badge-warning', label: 'Partial Audit' },
    'limited audit': { cls: 'badge-warning', label: 'Limited Audit' },
    'not auditable': { cls: 'badge-neutral', label: 'Not Auditable' }
  };
  const cfg = map[v] || { cls: 'badge-neutral', label: value || 'Unknown' };
  return <span className={`badge ${cfg.cls}`}>{cfg.label}</span>;
}

export function Favicon({ url, size = 20 }) {
  const [err, setErr] = useState(false);
  let domain = '';
  try {
    domain = new URL(url.startsWith('http') ? url : `https://${url}`).hostname;
  } catch {
    domain = '';
  }

  if (!domain || err) {
    return (
      <div
        style={{
          width: size + 10,
          height: size + 10,
          borderRadius: 7,
          background: 'var(--primary-soft)',
          color: 'var(--primary)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0
        }}
      >
        <Globe size={Math.round(size * 0.72)} />
      </div>
    );
  }

  return (
    <div
      style={{
        width: size + 10,
        height: size + 10,
        borderRadius: 7,
        background: 'var(--surface-2)',
        border: '1px solid var(--border)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        overflow: 'hidden'
      }}
    >
      <img
        src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`}
        alt=""
        width={size}
        height={size}
        onError={() => setErr(true)}
        style={{ display: 'block', borderRadius: 3 }}
      />
    </div>
  );
}

export function ProgressBar({ value }) {
  const num = value == null ? 0 : Math.max(0, Math.min(100, Number(value)));
  return (
    <div className="progress-track">
      <div
        className="progress-fill"
        style={{
          width: `${num}%`,
          background: getScoreColor(value)
        }}
      />
    </div>
  );
}

export function CopyButton({ text, label = 'Copy', toastLabel = 'Content' }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopied(true);
    toast.success(`Copied ${toastLabel} to clipboard`);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <button type="button" className="btn-secondary btn-sm" onClick={handleCopy}>
      {copied ? <Check size={13} color="var(--success)" /> : <Copy size={13} />}
      <span>{copied ? 'Copied' : label}</span>
    </button>
  );
}

export function Modal({ open, onClose, title, subtitle, children, footer, size = 'md' }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div
        className={`modal-panel ${size === 'lg' ? 'lg' : ''}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h3 style={{ fontSize: '1.02rem' }}>{title}</h3>
            {subtitle && (
              <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: 2 }}>
                {subtitle}
              </p>
            )}
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close modal">
            <X size={16} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-footer">{footer}</div>}
      </div>
    </div>
  );
}

export function ConfirmDialog({ open, onClose, onConfirm, title, message, confirmText = 'Confirm', danger = true, busy = false }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button
            type="button"
            className={danger ? 'btn-danger' : ''}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? 'Processing…' : confirmText}
          </button>
        </>
      }
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
        <div
          style={{
            width: 38,
            height: 38,
            borderRadius: 10,
            background: danger ? 'var(--danger-bg)' : 'var(--primary-soft)',
            color: danger ? 'var(--danger)' : 'var(--primary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0
          }}
        >
          <AlertTriangle size={18} />
        </div>
        <p style={{ fontSize: '0.9rem', color: 'var(--text)', lineHeight: 1.55 }}>{message}</p>
      </div>
    </Modal>
  );
}

export function PageSkeleton({ cards = 4 }) {
  return (
    <div>
      <div className="kpi-grid">
        {Array.from({ length: cards }).map((_, i) => (
          <div key={i} className="stat-card">
            <div className="skeleton" style={{ height: 14, width: '48%' }} />
            <div className="skeleton" style={{ height: 32, width: '65%' }} />
            <div className="skeleton" style={{ height: 12, width: '75%' }} />
          </div>
        ))}
      </div>
      <div className="card">
        <div className="skeleton" style={{ height: 18, width: 220, marginBottom: 16 }} />
        <div className="skeleton" style={{ height: 210, width: '100%' }} />
      </div>
    </div>
  );
}

export function EmptyState({ icon: Icon = Info, title, description, action }) {
  return (
    <div className="empty-state">
      <div className="empty-icon">
        <Icon size={22} />
      </div>
      <h4 style={{ fontSize: '0.98rem' }}>{title}</h4>
      {description && (
        <p style={{ color: 'var(--text-muted)', fontSize: '0.84rem', maxWidth: 440 }}>
          {description}
        </p>
      )}
      {action && <div style={{ marginTop: 6 }}>{action}</div>}
    </div>
  );
}

export function SeverityIcon({ severity }) {
  const s = (severity || '').toLowerCase();
  if (s === 'critical') return <AlertCircle size={15} color="var(--danger)" />;
  if (s === 'high') return <AlertTriangle size={15} color="var(--warning)" />;
  if (s === 'medium') return <Info size={15} color="var(--info)" />;
  if (s === 'pass') return <CheckCircle2 size={15} color="var(--success)" />;
  return <Info size={15} color="var(--text-muted)" />;
}
