require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rate = require('express-rate-limit');
const db = require('./config/db');
const { runDueMonitoringJobs, startScheduler, stopScheduler } = require('./services/monitor');

const app = express();
const isProd = process.env.NODE_ENV === 'production';

// Render & reverse-proxy awareness so rate-limiting sees true client IPs
app.set('trust proxy', 1);

app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false
  })
);

const rawOrigins = [
  ...(process.env.FRONTEND_URL || process.env.CLIENT_URL || '').split(','),
  process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '',
  process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : ''
]
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

app.use(
  cors((req, cb) => {
    const origin = (req.headers.origin || '').replace(/\/+$/, '');
    if (!origin) return cb(null, { origin: true, credentials: true });

    // Always allow same-origin requests (single-URL full-stack mode on localhost or Render)
    const reqHost = req.headers.host;
    let originHost = '';
    try { originHost = new URL(origin).host; } catch {}
    if (reqHost && originHost && originHost === reqHost) {
      return cb(null, { origin: true, credentials: true });
    }

    if (!rawOrigins.length || rawOrigins.includes(origin)) {
      return cb(null, { origin: true, credentials: true });
    }

    return cb(new Error('Origin not allowed by CORS'));
  })
);

app.use(express.json({ limit: '100kb' }));

// Health check endpoints for Render & uptime monitors (public, before auth middleware)
async function handleHealth(req, res) {
  try {
    if (typeof db.query === 'function') {
      await db.query('SELECT 1');
    }
    return res.json({
      ok: true,
      service: 'SEOVISTA API',
      db: 'connected',
      env: process.env.NODE_ENV || 'development',
      uptime_seconds: Math.round(process.uptime())
    });
  } catch (e) {
    return res.status(503).json({
      ok: false,
      service: 'SEOVISTA API',
      db: 'disconnected',
      error: isProd ? 'Database unavailable' : e.message
    });
  }
}

app.get('/api/health', handleHealth);
app.get('/healthz', handleHealth);

// Vercel Cron / External Scheduler endpoint for Daily/Weekly SEO Monitoring
app.get('/api/cron/monitoring', async (req, res) => {
  const expected = process.env.CRON_SECRET || '';
  if (!expected) {
    return res.status(503).json({ success: false, message: 'CRON_SECRET is not configured' });
  }
  const authHeader = String(req.headers.authorization || '');
  const supplied = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
  const a = Buffer.from(supplied);
  const b = Buffer.from(expected);
  if (!supplied || a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(401).json({ success: false, message: 'Unauthorized cron request' });
  }
  try {
    const results = await runDueMonitoringJobs({ maxJobs: 4, timeBudgetMs: 42000 });
    return res.json({ success: true, processed: results.length, results });
  } catch (e) {
    console.error('[Cron Monitoring Error]', e.message);
    return res.status(500).json({ success: false, message: 'Cron execution failed' });
  }
});

app.use('/api/auth', rate({ windowMs: 60000, limit: 30, standardHeaders: true, legacyHeaders: false }));
app.use('/api', rate({ windowMs: 60000, limit: 600, standardHeaders: true, legacyHeaders: false }));
app.use('/api', require('./routes'));

// Serve built React SPA when running as a standalone Node/Render web server (Vercel CDN serves client/dist directly)
const distPath = path.join(__dirname, '..', 'client', 'dist');
const indexHtml = path.join(distPath, 'index.html');
if (!process.env.VERCEL && fs.existsSync(indexHtml)) {
  app.use(express.static(distPath));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(indexHtml, (err) => {
      if (err) next();
    });
  });
} else {
  app.get('/', (req, res) => {
    res.json({ ok: true, service: 'SEOVISTA API', health: '/api/health' });
  });
}

app.use((err, req, res, next) => {
  console.error('[Server Error]', err.message);
  if (err.message === 'Origin not allowed by CORS') {
    return res.status(403).json({ success: false, message: 'CORS origin blocked' });
  }
  res.status(err.status || 500).json({
    success: false,
    message: isProd ? 'Server error' : err.message || 'Server error'
  });
});

module.exports = app;

if (require.main === module) {
  if (!process.env.JWT_SECRET) {
    console.error('JWT_SECRET missing');
    process.exit(1);
  }
  const port = Number(process.env.PORT || 5000);
  const server = app.listen(port, '0.0.0.0', () => {
    console.log(`SEOVISTA API on ${port} (${process.env.NODE_ENV || 'development'})`);
    startScheduler();
  });

  const shutdown = async () => {
    console.log('Shutting down SEOVISTA server gracefully...');
    stopScheduler();
    server.close(async () => {
      try {
        if (typeof db.end === 'function') await db.end();
      } catch {}
      process.exit(0);
    });
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}
