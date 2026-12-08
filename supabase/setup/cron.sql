-- Run once in Supabase > SQL Editor AFTER deploying the edge functions.
-- 1. Enable the extensions (Database > Extensions): pg_cron and pg_net.
-- 2. Save your service-role key in the vault (Project Settings > API > service_role):
--      select vault.create_secret('<SERVICE_ROLE_KEY>', 'service_role_key');
-- 3. Replace <PROJECT_REF> below with your project reference, then run this file.

-- nightly totals for the admin panel, 02:00 IST (20:30 UTC)
select cron.schedule('nightly-stats', '30 20 * * *', $$ select public.refresh_agent_stats(); $$);

-- WhatsApp reminders every morning, 09:00 IST (03:30 UTC)
select cron.schedule('send-reminders', '30 3 * * *', $$
  select net.http_post(
    url := 'https://<PROJECT_REF>.supabase.co/functions/v1/send-reminders',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key')),
    body := '{}'::jsonb
  );
$$);

-- make yourself a platform admin (use the email you sign in with on the admin panel)
-- insert into public.admins (user_id) select id from auth.users where email = 'you@youragency.com';
