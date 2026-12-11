require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const { Client } = require('pg');
const fs = require('fs');
const path = require('path');

function buildClientConfig(dbOverride) {
  const connString =
    process.env.POSTGRES_URL_NON_POOLING ||
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    '';
  if (connString) {
    const requireSsl =
      process.env.DATABASE_SSL === 'true' ||
      process.env.NODE_ENV === 'production' ||
      /sslmode=require/i.test(connString);
    return {
      connectionString: connString,
      ...(requireSsl ? { ssl: { rejectUnauthorized: false } } : {})
    };
  }
  return {
    host: process.env.DATABASE_HOST || 'localhost',
    port: Number(process.env.DATABASE_PORT || 5432),
    user: process.env.DATABASE_USER || 'postgres',
    password: process.env.DATABASE_PASSWORD,
    database: dbOverride || process.env.DATABASE_NAME || 'seovista_db'
  };
}

(async () => {
  const schemaSql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');

  try {
    if (!process.env.POSTGRES_URL_NON_POOLING && !process.env.DATABASE_URL && !process.env.POSTGRES_URL) {
      const name = process.env.DATABASE_NAME || 'seovista_db';
      if (!/^[a-zA-Z0-9_]+$/.test(name)) {
        console.error('Invalid DATABASE_NAME');
        process.exit(1);
      }
      const adminClient = new Client(buildClientConfig('postgres'));
      await adminClient.connect();
      const exists = await adminClient.query('SELECT 1 FROM pg_database WHERE datname=$1', [name]);
      if (!exists.rowCount) {
        await adminClient.query(`CREATE DATABASE "${name}"`);
        console.log('Created database', name);
      } else {
        console.log('Database exists');
      }
      await adminClient.end();
    }

    const dbClient = new Client(buildClientConfig());
    await dbClient.connect();
    await dbClient.query(schemaSql);
    await dbClient.end();
    console.log('Schema applied (existing data untouched).');
  } catch (e) {
    console.error('DB init failed:', e.message);
    process.exit(1);
  }
})();
