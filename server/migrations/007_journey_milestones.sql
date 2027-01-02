-- One-time operational milestones for photo collection and materials submission.
-- Apply once on an existing database. Do not rerun 001, 005, or 006.
begin;
alter table journey.projects add column if not exists photo_started_at timestamptz;
alter table journey.projects add column if not exists photo_completed_at timestamptz;
alter table journey.projects add column if not exists materials_submitted_at timestamptz;
alter table journey.projects add column if not exists photo_legacy boolean not null default false;

-- Existing projects keep operational timestamps, but browsers must not emit historical analytics.
update journey.projects set photo_legacy = true where photo_legacy = false;

update journey.projects p
set photo_started_at = s.first_saved
from (
  select project, min(created_at) as first_saved
  from journey.photos
  group by project
) s
where p.id = s.project and p.photo_started_at is null;

update journey.projects p
set photo_completed_at = s.reached_at
from (
  select ph.project, min(ph.created_at) as reached_at
  from journey.photos ph
  join journey.projects pr on pr.id = ph.project
  group by ph.project, pr.product, pr.duration
  having count(*) >= case
    when pr.product = 'premium' then 30
    when pr.product = 'song_only' then 2147483647
    when pr.duration = 'short' then 25
    when pr.duration = 'long' then 75
    else 50
  end
) s
where p.id = s.project and p.photo_completed_at is null;

update journey.projects
set materials_submitted_at = coalesce(updated_at, created_at)
where status in ('ready', 'production', 'delivered')
  and materials_submitted_at is null;
commit;
