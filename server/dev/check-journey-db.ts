import { Pool } from 'pg';
import { probe } from '../src/journey/probe';
async function main() {
  const connectionString = process.env.JOURNEY_DATABASE_URL;
  if (!connectionString) throw Error();
  const url = new URL(connectionString);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if ([...url.searchParams.keys()].some((k) => k.startsWith('ssl'))) throw Error();
  const pool = new Pool({
    connectionString,
    max: 1,
    connectionTimeoutMillis: 6000,
    ssl: local ? false : { rejectUnauthorized: true },
  });
  try {
    await probe(pool);
    console.log('Journey connection and permissions OK');
  } finally {
    await pool.end();
  }
}
main().catch(() => {
  console.error('Journey database unavailable or misconfigured');
  process.exitCode = 1;
});
