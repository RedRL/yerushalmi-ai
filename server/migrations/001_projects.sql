begin;
create schema journey;
revoke all on schema journey from public, anon, authenticated;
set local search_path = journey, pg_catalog;

create table profiles (
 id uuid primary key references auth.users(id), email text unique not null,
 language text not null, created_at timestamptz default now(), updated_at timestamptz default now()
);
create table projects (
 id uuid primary key default gen_random_uuid(), reference bigint generated always as identity (start with 10001) unique,
 request_id uuid unique not null, owner uuid references profiles,
 email text not null, name text not null, phone text not null, language text not null,
 experience text not null check(experience in ('clips','weddings')),
 product text not null check(product in ('song_only','video_new_song','video_existing_song','premium')),
 occasion text not null, event_date date, duration text check(duration in ('short','medium','long')),
 description text not null, attribution jsonb, coupon text,
 estimate integer not null check(estimate>=0), confirmed integer check(confirmed>=0), currency text default 'ILS',
 consented_at timestamptz not null default now(),
 payment text not null default 'unpaid' check(payment in ('paid','unpaid','refunded')),
 status text not null default 'inquiry' check(status in ('inquiry','ready','production','delivered')),
 created_at timestamptz default now(), updated_at timestamptz default now(),
 check(status not in ('production','delivered') or payment='paid'),
 check(product='premium' or duration is not null)
);
create index on projects(owner);
create index on projects(email) where owner is null;
create table details (
 project uuid primary key references projects, data jsonb not null default '{}',
 version integer not null default 0, updated_at timestamptz default now()
);
create table links (
 nonce uuid,
 project uuid primary key references projects, digest text unique not null, created_at timestamptz default now(),
 expires timestamptz not null, revoked boolean not null default false
);
create table photos (
 id uuid primary key, project uuid not null references projects, object_key text unique not null,
 version integer default 0 not null, filename text not null, bytes integer not null check(bytes>0), mime text not null, digest text not null,
 contributor text, shared boolean not null, note text not null, favorite boolean default false, position integer not null,
 created_at timestamptz default now(), unique(project,digest)
);
create table jobs (
 id uuid primary key default gen_random_uuid(), project uuid references projects,
 kind text not null check(kind in ('business','customer','ready','delete')), object_key text,
 due timestamptz default now(), attempts integer default 0
);
create index on jobs(due);
do $$ declare t text; begin
 foreach t in array array['profiles','projects','details','links','photos','jobs'] loop
 execute format('alter table journey.%I enable row level security',t);
 execute format('revoke all on journey.%I from public, anon, authenticated',t);
 end loop;
end $$;
commit;
