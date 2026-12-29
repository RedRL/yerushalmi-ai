-- Optional on Supabase production ONLY after public rollout and queue review.
-- Requires pg_cron and pg_net. Run as the dashboard database owner.
-- No customer identifiers, secrets or job contents leave the database.
-- Disable before rollback: select cron.unschedule('yerushalmi-pending-jobs');
select cron.schedule('yerushalmi-pending-jobs', '*/5 * * * *', $job$
  select net.http_get(
    url := 'https://api.yerushalmi.ai/api/health',
    timeout_milliseconds := 90000
  )
  where exists (
    select 1 from journey.jobs
    where due <= now() and attempts < 12
  );
$job$);
