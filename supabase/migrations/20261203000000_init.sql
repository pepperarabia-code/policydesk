-- PolicyDesk — initial schema
-- Agents own their data. Row-level security makes the database refuse any read or
-- write of another agent's rows. Platform admins see accounts, plans and totals,
-- and an agent's records only when that agent turns on support access.

create extension if not exists pgcrypto;

-- ---------- plans ----------
create table public.plans (
  code text primary key,
  label text not null,
  months int not null,            -- 0 = trial (uses trial_days)
  price_inr numeric not null,
  scans_per_month int not null,   -- AI policy scans
  whatsapp_per_month int not null,-- automatic WhatsApp reminders
  sort int not null default 0
);
insert into public.plans (code, label, months, price_inr, scans_per_month, whatsapp_per_month, sort) values
  ('trial',      'Free trial (14 days)', 0,    0, 10,   0, 0),
  ('monthly',    'Monthly',              1,  199, 30, 200, 1),
  ('halfyearly', '6 months',             6, 1100, 30, 200, 2),
  ('yearly',     '1 year',              12, 2200, 30, 200, 3);

-- ---------- agents (one row per signed-up user) ----------
create table public.agents (
  id uuid primary key references auth.users on delete cascade,
  name text not null default '',
  mobile text, email text, agency text, address text, licence text,
  tagline text default 'Your trusted insurance advisor',
  photo text,                       -- small data URL used on posters
  show_email boolean not null default true,
  plan text not null default 'trial' references public.plans(code),
  plan_expires_at timestamptz not null default (now() + interval '14 days'),
  status text not null default 'active' check (status in ('active','suspended')),
  auto_remind boolean not null default true,
  remind_days text not null default '7,1',
  insurers text[] not null default '{}',
  bank jsonb not null default '{}',
  allow_support boolean not null default false,
  onboarded boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.admins (
  user_id uuid primary key references auth.users on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from admins where user_id = auth.uid())
$$;

create or replace function public.agent_active(uid uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from agents where id = uid and status = 'active' and plan_expires_at > now())
$$;

-- new auth user -> agent row on the free trial
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into agents (id, email) values (new.id, new.email) on conflict do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- agents may edit their profile but not their plan, expiry or status
create or replace function public.agents_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then
    new.plan := old.plan; new.plan_expires_at := old.plan_expires_at; new.status := old.status;
  else
    if new.plan is distinct from old.plan or new.plan_expires_at is distinct from old.plan_expires_at or new.status is distinct from old.status then
      insert into audit_log (admin_id, agent_id, action, detail)
      values (auth.uid(), old.id, 'account_change', jsonb_build_object('plan', new.plan, 'expires', new.plan_expires_at, 'status', new.status));
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;

-- ---------- agent-owned data ----------
-- Core columns are typed for rules, reports and reminders; everything else lives in "extra".
create table public.sub_agents (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null default auth.uid() references public.agents on delete cascade,
  name text not null, mobile text, email text, share numeric not null default 0,
  extra jsonb not null default '{}', created_at timestamptz not null default now()
);

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null default auth.uid() references public.agents on delete cascade,
  type text not null default 'ind' check (type in ('ind','corp')),
  name text not null, mobile text, email text,
  sub_agent_id text, dob date, anniversary date,
  extra jsonb not null default '{}',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index on public.customers (agent_id, mobile);

create table public.policies (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null default auth.uid() references public.agents on delete cascade,
  customer_id uuid not null references public.customers on delete cascade,
  cat text not null check (cat in ('life','health','motor','wc','sme')),
  policy_no text, insurer text, holder text, sub_agent_id text,
  mode text not null default 'Yearly',
  start_date date, end_date date, maturity date,
  net numeric not null default 0, gst_pct numeric not null default 0, total numeric not null default 0,
  comm_pct numeric not null default 0, sub_share numeric not null default 0, commission numeric not null default 0,
  paid text[] not null default '{}',     -- due dates already paid (YYYY-MM-DD)
  renewed_to uuid, status_override text,
  extra jsonb not null default '{}',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index on public.policies (agent_id, end_date);
create index on public.policies (agent_id, customer_id);

create table public.claims (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null default auth.uid() references public.agents on delete cascade,
  policy_id uuid not null references public.policies on delete cascade,
  date date, type text, claimed numeric default 0, settled numeric default 0, status text,
  extra jsonb not null default '{}', created_at timestamptz not null default now()
);

create table public.endorsements (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null default auth.uid() references public.agents on delete cascade,
  policy_id uuid not null references public.policies on delete cascade,
  date date, type text, premium numeric default 0, status text,
  extra jsonb not null default '{}', created_at timestamptz not null default now()
);

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null default auth.uid() references public.agents on delete cascade,
  name text not null, mobile text, cat text, status text not null default 'New',
  sub_agent_id text, follow_up date, customer_id uuid,
  extra jsonb not null default '{}', created_at timestamptz not null default now()
);

-- ---------- usage, stats, content, audit ----------
create table public.usage (
  agent_id uuid not null references public.agents on delete cascade,
  month text not null,              -- YYYY-MM
  scans int not null default 0, whatsapp int not null default 0,
  primary key (agent_id, month)
);

create table public.agent_stats (
  agent_id uuid primary key references public.agents on delete cascade,
  customers int not null default 0, policies int not null default 0,
  premium_total numeric not null default 0, premium_this_month numeric not null default 0,
  renewals_due_30 int not null default 0, leads int not null default 0, leads_converted int not null default 0,
  updated_at timestamptz not null default now()
);

create table public.reminders_log (
  id bigserial primary key,
  agent_id uuid not null references public.agents on delete cascade,
  policy_id uuid not null references public.policies on delete cascade,
  due_date date not null, days_before int not null, channel text not null default 'whatsapp',
  status text not null, detail text, sent_at timestamptz not null default now(),
  unique (policy_id, due_date, days_before, channel)
);

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null, body text, active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.poster_templates (
  id uuid primary key default gen_random_uuid(),
  cat text not null default 'Greetings', name text not null, head text not null, msg text,
  date_mmdd text, color text default '#0E6B4F', active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.audit_log (
  id bigserial primary key,
  admin_id uuid, agent_id uuid, action text not null, detail jsonb,
  at timestamptz not null default now()
);

create trigger agents_guard before update on public.agents for each row execute function public.agents_guard();

-- ---------- row-level security ----------
alter table public.plans enable row level security;
alter table public.agents enable row level security;
alter table public.admins enable row level security;
alter table public.sub_agents enable row level security;
alter table public.customers enable row level security;
alter table public.policies enable row level security;
alter table public.claims enable row level security;
alter table public.endorsements enable row level security;
alter table public.leads enable row level security;
alter table public.usage enable row level security;
alter table public.agent_stats enable row level security;
alter table public.reminders_log enable row level security;
alter table public.announcements enable row level security;
alter table public.poster_templates enable row level security;
alter table public.audit_log enable row level security;

create policy "plans readable" on public.plans for select using (true);
create policy "admins edit plans" on public.plans for all using (is_admin()) with check (is_admin());

create policy "agent reads self" on public.agents for select using (id = auth.uid() or is_admin());
create policy "agent edits self" on public.agents for update using (id = auth.uid() or is_admin()) with check (id = auth.uid() or is_admin());

create policy "admins see admins" on public.admins for select using (user_id = auth.uid() or is_admin());

-- the same four rules on every agent-owned table:
-- read own rows always (so an expired agent can still export), write only while the plan is active,
-- and admins read only where the agent allowed support access
do $$
declare t text;
begin
  foreach t in array array['sub_agents','customers','policies','claims','endorsements','leads'] loop
    execute format('create policy "own read" on public.%I for select using (agent_id = auth.uid() or (is_admin() and exists (select 1 from agents a where a.id = agent_id and a.allow_support)))', t);
    execute format('create policy "own insert" on public.%I for insert with check (agent_id = auth.uid() and agent_active())', t);
    execute format('create policy "own update" on public.%I for update using (agent_id = auth.uid()) with check (agent_id = auth.uid() and agent_active())', t);
    execute format('create policy "own delete" on public.%I for delete using (agent_id = auth.uid())', t);
  end loop;
end $$;

create policy "usage read" on public.usage for select using (agent_id = auth.uid() or is_admin());
create policy "stats read" on public.agent_stats for select using (agent_id = auth.uid() or is_admin());
create policy "reminders read" on public.reminders_log for select using (agent_id = auth.uid() or is_admin());
create policy "announcements read" on public.announcements for select using (active or is_admin());
create policy "announcements admin" on public.announcements for all using (is_admin()) with check (is_admin());
create policy "posters read" on public.poster_templates for select using (active or is_admin());
create policy "posters admin" on public.poster_templates for all using (is_admin()) with check (is_admin());
create policy "audit admin" on public.audit_log for select using (is_admin());

-- ---------- functions used by the apps ----------
-- nightly totals for the admin panel (and any performance reports)
create or replace function public.refresh_agent_stats() returns void
language sql security definer set search_path = public as $$
  insert into agent_stats (agent_id, customers, policies, premium_total, premium_this_month, renewals_due_30, leads, leads_converted, updated_at)
  select a.id,
    (select count(*) from customers c where c.agent_id = a.id),
    (select count(*) from policies p where p.agent_id = a.id and p.renewed_to is null),
    coalesce((select sum(total) from policies p where p.agent_id = a.id and p.renewed_to is null), 0),
    coalesce((select sum(total) from policies p where p.agent_id = a.id and p.created_at >= date_trunc('month', now())), 0),
    (select count(*) from policies p where p.agent_id = a.id and p.renewed_to is null and p.cat <> 'life' and p.end_date between current_date and current_date + 30),
    (select count(*) from leads l where l.agent_id = a.id),
    (select count(*) from leads l where l.agent_id = a.id and l.status = 'Converted'),
    now()
  from agents a
  on conflict (agent_id) do update set customers = excluded.customers, policies = excluded.policies,
    premium_total = excluded.premium_total, premium_this_month = excluded.premium_this_month,
    renewals_due_30 = excluded.renewals_due_30, leads = excluded.leads, leads_converted = excluded.leads_converted, updated_at = now();
$$;
revoke execute on function public.refresh_agent_stats() from public, anon, authenticated;

-- usage counter, called only by server functions (service role)
create or replace function public.bump_usage(uid uuid, kind text, n int default 1) returns int
language plpgsql security definer set search_path = public as $$
declare m text := to_char(now() at time zone 'Asia/Kolkata', 'YYYY-MM'); v int;
begin
  insert into usage (agent_id, month) values (uid, m) on conflict do nothing;
  if kind = 'scans' then update usage set scans = scans + n where agent_id = uid and month = m returning scans into v;
  else update usage set whatsapp = whatsapp + n where agent_id = uid and month = m returning whatsapp into v; end if;
  return v;
end $$;
revoke execute on function public.bump_usage(uuid, text, int) from public, anon, authenticated;

-- admin: give an agent a plan (manual activation until in-app purchases are connected)
create or replace function public.admin_set_plan(target uuid, plan_code text) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare m int; base timestamptz; exp timestamptz;
begin
  if not is_admin() then raise exception 'not allowed'; end if;
  select months into m from plans where code = plan_code;
  if m is null then raise exception 'unknown plan'; end if;
  select greatest(plan_expires_at, now()) into base from agents where id = target;
  exp := case when m = 0 then now() + interval '14 days' else base + make_interval(months => m) end;
  update agents set plan = plan_code, plan_expires_at = exp, status = 'active' where id = target;
  return exp;
end $$;

-- admin: overview rows for the agents table
create or replace function public.admin_agents() returns table (
  id uuid, name text, email text, mobile text, agency text, plan text, plan_expires_at timestamptz, status text,
  created_at timestamptz, customers int, policies int, premium_total numeric, renewals_due_30 int, scans int, whatsapp int, allow_support boolean)
language sql stable security definer set search_path = public as $$
  select a.id, a.name, a.email, a.mobile, a.agency, a.plan, a.plan_expires_at, a.status, a.created_at,
    coalesce(s.customers, 0), coalesce(s.policies, 0), coalesce(s.premium_total, 0), coalesce(s.renewals_due_30, 0),
    coalesce(u.scans, 0), coalesce(u.whatsapp, 0), a.allow_support
  from agents a
  left join agent_stats s on s.agent_id = a.id
  left join usage u on u.agent_id = a.id and u.month = to_char(now() at time zone 'Asia/Kolkata', 'YYYY-MM')
  where is_admin()
  order by a.created_at desc
$$;

-- ---------- file storage: one private folder per agent ----------
insert into storage.buckets (id, name, public) values ('docs', 'docs', false) on conflict do nothing;
create policy "agent files read" on storage.objects for select using (bucket_id = 'docs' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "agent files write" on storage.objects for insert with check (bucket_id = 'docs' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "agent files delete" on storage.objects for delete using (bucket_id = 'docs' and (storage.foldername(name))[1] = auth.uid()::text);
