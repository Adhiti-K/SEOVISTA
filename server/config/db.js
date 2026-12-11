require('dotenv').config({ path: require('path').join(__dirname, '..', '..', '.env') });
const { Pool } = require('pg');

const connString = process.env.DATABASE_URL || '';
const useUrl = Boolean(connString);
const requireSsl =
  process.env.DATABASE_SSL === 'true' ||
  (process.env.NODE_ENV === 'production' && useUrl) ||
  (useUrl && /sslmode=require|supabase\.(co|com)/i.test(connString));

const poolConfig = useUrl
  ? {
      connectionString: connString,
      ...(requireSsl ? { ssl: { rejectUnauthorized: false } } : {})
    }
  : {
      host: process.env.DATABASE_HOST || 'localhost',
      port: Number(process.env.DATABASE_PORT || 5432),
      user: process.env.DATABASE_USER || 'postgres',
      password: process.env.DATABASE_PASSWORD,
      database: process.env.DATABASE_NAME || 'seovista_db'
    };

const pool = new Pool({
  ...poolConfig,
  max: useUrl ? 15 : 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000
});

pool.on('error', (err) => {
  console.error('[PostgreSQL Pool Error]', err.message);
});

module.exports = pool;
