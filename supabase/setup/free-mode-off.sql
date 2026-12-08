-- Switch FREE MODE off: new sign-ups get the normal 14-day trial again.
-- Existing agents keep their 10-year access unless you change them in the admin panel.
alter table public.agents alter column plan_expires_at set default now() + interval '14 days';
update public.plans set scans_per_month = 10, whatsapp_per_month = 0, docs_limit = 25 where code = 'trial';
