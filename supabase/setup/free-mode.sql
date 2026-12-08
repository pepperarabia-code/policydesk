-- FREE MODE (testing / launch without payments)
-- Run this once in the Supabase SQL Editor AFTER the migrations.
-- Every agent (existing and new) gets full access for 10 years, with the normal plan limits.
-- To switch payments on later, run free-mode-off.sql.

alter table public.agents alter column plan_expires_at set default now() + interval '10 years';
update public.plans set scans_per_month = 30, whatsapp_per_month = 200, docs_limit = 500 where code = 'trial';

begin;
select set_config('policydesk.payment', 'on', true);  -- lets this script change plans past the guard
update public.agents set plan_expires_at = greatest(plan_expires_at, now() + interval '10 years');
commit;
