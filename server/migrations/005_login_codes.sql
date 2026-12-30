-- Four-digit personal-area codes. Apply once on an existing database.
begin;
create table if not exists journey.login_codes (
  email text primary key,
  digest text not null,
  sealed text not null,
  expires timestamptz not null,
  sent_at timestamptz not null,
  tries integer not null default 0
);
alter table journey.login_codes enable row level security;
revoke all on journey.login_codes from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'journey_server') then
    grant select, insert, update, delete on journey.login_codes to journey_server;
    drop policy if exists server_access on journey.login_codes;
    create policy server_access on journey.login_codes
      for all to journey_server using (true) with check (true);
  end if;
end $$;
commit;
