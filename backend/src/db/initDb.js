import fs from 'fs/promises';
import path from 'path';
import pg from 'pg';
import { fileURLToPath } from 'url';
import { env } from '../config/env.js';
import { pool, closePool } from '../config/db.js';

const { Client } = pg;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function ensureDatabaseExists() {
  try {
    await pool.query('SELECT 1');
    const parsedUrl = new URL(env.databaseUrl);
    const dbName = parsedUrl.pathname.replace(/^\//, '') || 'target database';
    console.log(`Connected to PostgreSQL database "${dbName}".`);
    return;
  } catch (err) {
    // PostgreSQL error 3D000 = database does not exist yet (expected on fresh local setup)
    if (err.code !== '3D000') {
      throw err;
    }
  }

  const parsedUrl = new URL(env.databaseUrl);
  const dbName = parsedUrl.pathname.replace(/^\//, '');

  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(dbName)) {
    throw new Error(`Unsafe database name in DATABASE_URL: "${dbName}"`);
  }

  parsedUrl.pathname = '/postgres';
  const adminClient = new Client({
    connectionString: parsedUrl.toString(),
    ssl: env.dbSsl ? { rejectUnauthorized: false } : false,
  });

  await adminClient.connect();
  try {
    const check = await adminClient.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      [dbName]
    );
    if (check.rowCount === 0) {
      await adminClient.query(`CREATE DATABASE "${dbName}"`);
      console.log(`Created PostgreSQL database "${dbName}".`);
    } else {
      console.log(`PostgreSQL database "${dbName}" already exists.`);
    }
  } finally {
    await adminClient.end();
  }
}

export async function runSchema() {
  await ensureDatabaseExists();
  const schemaPath = path.join(__dirname, 'schema.sql');
  const sql = await fs.readFile(schemaPath, 'utf8');
  await pool.query(sql);
  console.log('Applied schema.sql successfully.');
}

if (process.argv[1] === __filename) {
  runSchema()
    .then(async () => {
      await closePool();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error('Database initialization failed:', err.message);
      await closePool();
      process.exit(1);
    });
}
