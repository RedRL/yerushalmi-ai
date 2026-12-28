// Operator-only CLI. No HTTP route and no logging of addresses, files or messages.
import { db } from './db';
import { probe } from './probe';
import { z } from 'zod';

async function main() {
  if (!process.env.JOURNEY_DATABASE_URL) throw Error();
  await probe(db);
  const [action, id, ack] = process.argv.slice(2);
  if (action === 'status') {
    const { rows } = await db.query(`select kind, count(*) pending,
      count(*) filter(where attempts>=12 and due<=now()) exhausted,
      count(*) filter(where due<now()-interval '10 minutes') overdue
      from journey.jobs group by kind`);
    console.table(rows);
    const failed = await db.query(
      'select id,kind,attempts,due from journey.jobs where attempts>=12 and due<=now() order by due limit 100',
    );
    if (failed.rowCount) console.table(failed.rows);
    if (rows.some((r) => Number(r.exhausted) || Number(r.overdue))) process.exitCode = 2;
    return;
  }
  if (
    action === 'retry' &&
    z.string().uuid().safeParse(id).success &&
    ack === '--verified-not-delivered'
  ) {
    const result = await db.query(
      `update journey.jobs set attempts=0,due=now()
      where id=$1 and attempts>=12 and due<=now()`,
      [id],
    );
    if (result.rowCount !== 1) throw Error();
    console.log('Requeued one exhausted task with its original ID');
    return;
  }
  throw Error();
}
main()
  .catch(() => {
    process.exitCode = 1;
    console.error('Queue operation failed or not eligible');
  })
  .finally(() => db.end());
