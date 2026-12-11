require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const db = require('./config/db');
const { runDueMonitoringJobs, recoverStaleJobs } = require('./services/monitor');

const POLL_MS = Number(process.env.MONITOR_POLL_MS || 60 * 1000);
let timer = null;

async function tick() {
  try {
    const out = await runDueMonitoringJobs();
    if (out.length) {
      console.log(`[SEOVISTA Worker] Processed ${out.length} monitoring job(s).`);
    }
  } catch (e) {
    console.error('[SEOVISTA Worker Error]', e.message);
  }
}

(async () => {
  if (!process.env.DATABASE_URL && !process.env.DATABASE_HOST) {
    console.error('Database configuration missing for SEOVISTA worker');
    process.exit(1);
  }
  console.log(`SEOVISTA Monitoring Worker started (poll=${POLL_MS}ms)`);
  await recoverStaleJobs();
  await tick();
  timer = setInterval(tick, POLL_MS);
})();

const shutdown = async () => {
  if (timer) clearInterval(timer);
  try { await db.end(); } catch {}
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
