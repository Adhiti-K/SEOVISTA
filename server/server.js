require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rate = require('express-rate-limit');
const db = require('./config/db');
const { startScheduler, stopScheduler } = require('./services/monitor');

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

const rawOrigins = (process.env.FRONTEND_URL || process.env.CLIENT_URL || '')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

function isAllowedOrigin(origin) {
  if (!rawOrigins.length || rawOrigins.includes(origin)) return true;
  // Support optional wildcard entries in FRONTEND_URL such as https://*.vercel.app
  return rawOrigins.some((pattern) => {
    if (!pattern.includes('*.')) return false;
    const regex = new RegExp('^' + pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace('\\*', '[a-z0-9-]+') + '$', 'i');
    return regex.test(origin);
  });
}

app.use(
  cors((req, cb) => {
    const origin = (req.headers.origin || '').replace(/\/+$/, '');
    if (!origin) return cb(null, { origin: true, credentials: true });

    // Always allow same-origin requests (single-URL full-stack mode on localhost)
    const reqHost = req.headers.host;
    let originHost = '';
    try { originHost = new URL(origin).host; } catch {}
    if (reqHost && originHost && originHost === reqHost) {
      return cb(null, { origin: true, credentials: true });
    }

    if (isAllowedOrigin(origin)) {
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

app.use('/api/auth', rate({ windowMs: 60000, limit: 30, standardHeaders: true, legacyHeaders: false }));
app.use('/api', rate({ windowMs: 60000, limit: 600, standardHeaders: true, legacyHeaders: false }));
app.use('/api', require('./routes'));

// Serve built React SPA when present (for local single-URL mode)
const distPath = path.join(__dirname, '..', 'client', 'dist');
const indexHtml = path.join(distPath, 'index.html');
if (fs.existsSync(indexHtml)) {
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
