-- Run once after storing these two secrets in Supabase Vault:
--   brandforge_app_url     = https://brandforge-q23p.onrender.com
--   brandforge_cron_secret = the same CRON_SECRET used by Render
--
-- Supabase Dashboard path:
--   Project Settings -> Vault -> Add new secret

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

select cron.unschedule(jobid)
from cron.job
where jobname in ('brandforge-autopilot-daily', 'brandforge-publish-due');

select cron.schedule(
  'brandforge-autopilot-daily',
  '0 6 * * *',
  $$
  select net.http_post(
    url := (
      select decrypted_secret
      from vault.decrypted_secrets
      where name = 'brandforge_app_url'
    ) || '/api/cron/autopilot',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (
        select decrypted_secret
        from vault.decrypted_secrets
        where name = 'brandforge_cron_secret'
      )
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 10000
  );
  $$
);

select cron.schedule(
  'brandforge-publish-due',
  '*/5 * * * *',
  $$
  select net.http_post(
    url := (
      select decrypted_secret
      from vault.decrypted_secrets
      where name = 'brandforge_app_url'
    ) || '/api/cron/publish',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (
        select decrypted_secret
        from vault.decrypted_secrets
        where name = 'brandforge_cron_secret'
      )
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  $$
);

select jobid, jobname, schedule, active
from cron.job
where jobname in ('brandforge-autopilot-daily', 'brandforge-publish-due')
order by jobname;
