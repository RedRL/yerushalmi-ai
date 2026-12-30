-- Empty-environment grants for the journey API role.
-- Create the login separately and set its password outside this script.
-- Example (do not commit a password):
--   create role journey_server login noinherit connection limit 12 nosuperuser nobypassrls;
--   alter role journey_server password '...';

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'journey_server') then
    raise exception 'Create role journey_server before running this script';
  end if;
end $$;

grant usage on schema journey to journey_server;
grant select, insert, update on journey.projects, journey.photos, journey.jobs, journey.links, journey.details, journey.login_codes to journey_server;
grant delete on journey.projects, journey.photos, journey.jobs, journey.links, journey.details, journey.login_codes to journey_server;
grant insert (id, email, language) on journey.profiles to journey_server;
grant update (email, updated_at) on journey.profiles to journey_server;
grant select (id, email) on journey.profiles to journey_server;

do $$
declare t text;
begin
  foreach t in array array['profiles','projects','details','links','photos','jobs','login_codes'] loop
    execute format('drop policy if exists server_access on journey.%I', t);
    execute format(
      'create policy server_access on journey.%I for all to journey_server using (true) with check (true)',
      t
    );
  end loop;
end $$;
