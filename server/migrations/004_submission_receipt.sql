-- Run once before deploying the new final-submission notification.
begin;
alter table journey.jobs drop constraint jobs_kind_check;
alter table journey.jobs add constraint jobs_kind_check
  check (kind in ('business','customer','ready','submitted','delete'));
commit;
