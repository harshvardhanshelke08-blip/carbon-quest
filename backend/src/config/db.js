import pg from 'pg';
import { env } from './env.js';

const { Pool } = pg;

export const pool = new Pool({
  connectionString: env.databaseUrl,
  ssl: env.dbSsl ? { rejectUnauthorized: false } : false,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
});

pool.on('error', (err) => {
  console.error('[PostgreSQL Pool Error]', err.message);
});

export async function query(text, params = []) {
  return pool.query(text, params);
}

export async function getClient() {
  return pool.connect();
}

export async function testDbConnection() {
  const result = await pool.query('SELECT NOW() AS server_time, current_database() AS database_name');
  return result.rows[0];
}

export async function closePool() {
  if (!pool.ended && !pool.ending) {
    await pool.end();
  }
}
