-- Read-only verification after 001_projects.sql. Expect six table rows, all checks true.
with expected(name) as (
  values ('profiles'), ('projects'), ('details'), ('links'), ('photos'), ('jobs')
)
select e.name,
       c.oid is not null as table_present,
       coalesce(c.relrowsecurity, false) as rls_enabled,
       not has_schema_privilege('anon', n.oid, 'USAGE')
         and not has_schema_privilege('authenticated', n.oid, 'USAGE') as schema_private,
       not has_table_privilege('anon', c.oid, 'SELECT, INSERT, UPDATE, DELETE')
         and not has_table_privilege('authenticated', c.oid, 'SELECT, INSERT, UPDATE, DELETE') as table_private
from expected e
left join pg_namespace n on n.nspname = 'journey'
left join pg_class c on c.relnamespace = n.oid and c.relname = e.name and c.relkind = 'r'
order by e.name;

-- Columns, keys and indexes the API depends on.
select
  exists(select 1 from information_schema.columns where table_schema='journey' and table_name='links' and column_name='nonce') as links_nonce,
  exists(select 1 from information_schema.columns where table_schema='journey' and table_name='projects' and column_name='request_id') as request_id,
  exists(select 1 from pg_constraint where conname='projects_request_id_key' or (conrelid='journey.projects'::regclass and contype='u' and pg_get_constraintdef(oid) like '%request_id%')) as request_id_unique,
  exists(select 1 from pg_indexes where schemaname='journey' and tablename='projects' and indexdef like '%(owner)%') as projects_owner_idx,
  exists(select 1 from pg_indexes where schemaname='journey' and tablename='jobs' and indexdef like '%(due)%') as jobs_due_idx,
  exists(select 1 from pg_constraint where conrelid='journey.photos'::regclass and contype='u' and pg_get_constraintdef(oid) like '%project, digest%') as photos_digest_unique;

-- Run as admin. Every grant is tested independently.
do $$
begin
  if not exists(select from pg_constraint where conrelid='journey.jobs'::regclass and conname='jobs_kind_check' and pg_get_constraintdef(oid) like '%submitted%') then raise exception 'Missing receipt migration'; end if;
  if not exists (select from pg_roles where rolname='journey_server' and rolcanlogin and not (rolsuper or rolbypassrls or rolinherit or rolcreaterole or rolcreatedb))
  or not has_schema_privilege('journey_server','journey','usage')
  or has_schema_privilege('journey_server','journey','create')
  or has_table_privilege('journey_server','journey.profiles','delete,truncate')
  or exists(select from unnest(array['projects','photos','jobs','links','details']) t
    cross join unnest(array['SELECT','INSERT','UPDATE','DELETE']) p
    where not has_table_privilege('journey_server','journey.'||t,p))
  then raise exception 'Unexpected journey server grants'; end if;
end $$;
