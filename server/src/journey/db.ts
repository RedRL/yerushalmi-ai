import { Pool, PoolClient } from 'pg';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { env } from '../config/env';
const url = process.env.JOURNEY_DATABASE_URL;
if (
  url &&
  !env.isProduction &&
  !['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname)
)
  throw Error('Use local PostgreSQL in development');
if (
  url &&
  env.isProduction &&
  [...new URL(url).searchParams.keys()].some((k) => k.toLowerCase().startsWith('ssl'))
)
  throw Error('Use the server TLS configuration');
export const db = new Pool({
  connectionString: process.env.JOURNEY_DATABASE_URL,
  max: 6,
  connectionTimeoutMillis: 6000,
  ssl: env.isProduction ? {
    rejectUnauthorized: true,
    ca: readFileSync(resolve(__dirname, '../../supabase-ca.crt'), 'utf8'),
  } : undefined,
});
db.on('error', () => console.error('Project database connection lost'));
export async function transaction<T>(fn: (c: PoolClient) => Promise<T>) {
  if (!process.env.JOURNEY_DATABASE_URL) throw Error();
  const c = await db.connect();
  try {
    await c.query('begin');
    const result = await fn(c);
    await c.query('commit');
    return result;
  } catch (e) {
    await c.query('rollback');
    throw e;
  } finally {
    c.release();
  }
}
