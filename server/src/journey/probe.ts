import type { Pool } from 'pg';
export async function probe(pool: Pool) {
  const query = {
    text: `select current_user = 'journey_server' as identity_ok,
  exists(select from pg_roles where rolname=current_user and rolcanlogin and not (rolsuper or rolbypassrls or rolcreatedb or rolcreaterole or rolinherit)) as restricted,
  has_schema_privilege('journey','USAGE') and not has_schema_privilege('journey','CREATE') as schema_ok,
  not has_table_privilege('journey.profiles','DELETE,TRUNCATE') as profile_restricted,
  (select bool_and(has_column_privilege('journey.profiles',col,priv))
    from (values ('id','INSERT'),('email','INSERT'),('language','INSERT'),('email','UPDATE'),('updated_at','UPDATE'),('id','SELECT'),('email','SELECT')) v(col,priv)) as profile_ok,
  (select bool_and(has_table_privilege('journey.'||t,p))
    from unnest(array['projects','photos','jobs','links','details','login_codes']) t
    cross join unnest(array['SELECT','INSERT','UPDATE','DELETE']) p) as operations_ok,
  (select count(*)=7 from pg_class c join pg_namespace n on c.relnamespace=n.oid
    where n.nspname='journey' and c.relname in ('profiles','projects','photos','links','jobs','details','login_codes')
    and c.relrowsecurity and exists(select from pg_policies where schemaname='journey' and tablename=c.relname and 'journey_server'=any(roles) and cmd='ALL')) as policies_ok,
  exists(select from information_schema.columns where table_schema='journey' and table_name='projects' and column_name='reference' and is_identity='NO') as reference_ok,
  exists(select from information_schema.columns where table_schema='journey' and table_name='projects' and column_name='photo_started_at') as milestones_ok,
  exists(select from information_schema.columns where table_schema='journey' and table_name='links' and column_name='nonce') as nonce_ok,
  exists(select from pg_constraint where conrelid='journey.jobs'::regclass and conname='jobs_kind_check' and pg_get_constraintdef(oid) like '%submitted%') as receipt_ok`,
    query_timeout: 5000,
  };
  const { rows } = await pool.query(query).catch((err: unknown) => {
    // Log only the driver status. Messages may contain private connection details.
    const code = (err as { code?: unknown } | null)?.code;
    console.error('Journey DB connection or query failed',
      typeof code === 'string' && /^[A-Z0-9_]{4,48}$/.test(code) ? code : 'UNKNOWN');
    throw Error('Database readiness failed');
  });
  const failed = Object.keys(rows[0] ?? {}).filter(key => rows[0][key] !== true);
  if (!rows.length || failed.length) {
    console.error('Journey DB checks failed', failed.join(','));
    throw Error('Database readiness failed');
  }
}
