-- PolicyDesk — documents (policy PDFs, KYC files) and logged support access
-- Run after 20261203000000_init.sql and 20261203010000_payments.sql.

-- ---------- documents ----------
-- How many files an agent may keep, per plan. Admins change it in the admin panel (Plans & prices).
alter table public.plans add column if not exists docs_limit int not null default 0;
update public.plans set docs_limit = case when code = 'trial' then 25 else 500 end;

-- Each row points to one file in the private "docs" bucket, under <agent id>/docs/.
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null default auth.uid() references public.agents on delete cascade,
  customer_id uuid references public.customers on delete cascade,
  policy_id uuid references public.policies on delete cascade,
  kind text not null default 'Other',
  name text not null,
  path text not null unique,
  mime text,
  size_bytes bigint not null default 0,
  extra jsonb not null default '{}',
  created_at timestamptz not null default now(),
  constraint documents_owner_link check (customer_id is not null or policy_id is not null),
  constraint documents_own_folder check (path like agent_id::text || '/docs/%')
);
create index on public.documents (agent_id, customer_id);
create index on public.documents (agent_id, policy_id);

-- files the agent may still store on their plan
create or replace function public.docs_left(uid uuid default auth.uid()) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((select p.docs_limit from agents a join plans p on p.code = a.plan where a.id = uid), 0)
       - (select count(*)::int from documents d where d.agent_id = uid)
$$;

alter table public.documents enable row level security;
create policy "own read" on public.documents for select using (agent_id = auth.uid());
create policy "own insert" on public.documents for insert with check (
  agent_id = auth.uid() and agent_active() and docs_left() > 0
  and (customer_id is null or exists (select 1 from customers c where c.id = customer_id and c.agent_id = auth.uid()))
  and (policy_id is null or exists (select 1 from policies p where p.id = policy_id and p.agent_id = auth.uid()))
);
create policy "own update" on public.documents for update using (agent_id = auth.uid()) with check (agent_id = auth.uid() and agent_active());
create policy "own delete" on public.documents for delete using (agent_id = auth.uid());

-- Files in the bucket: PDFs and photos only, 8 MB at most (the app checks the same), and only
-- while the agent's account is active. Reading and deleting stay allowed so agents keep access.
update storage.buckets set file_size_limit = 8388608,
  allowed_mime_types = array['application/pdf','image/jpeg','image/png','image/webp','image/heic','image/heif']
where id = 'docs';
drop policy if exists "agent files write" on storage.objects;
create policy "agent files write" on storage.objects for insert with check (
  bucket_id = 'docs' and (storage.foldername(name))[1] = auth.uid()::text and public.agent_active()
);

-- ---------- admin changes to shared content go to the audit log ----------
-- (plan, expiry and suspension changes are already logged by agents_guard)
create or replace function public.log_admin_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare r jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
begin
  if is_admin() then
    insert into audit_log (admin_id, action, detail)
    values (auth.uid(), tg_table_name || '_' || lower(tg_op),
            jsonb_build_object('id', coalesce(r->>'id', r->>'code'), 'title', coalesce(r->>'title', r->>'name', r->>'label')));
  end if;
  return null;
end $$;
create trigger plans_audit after insert or update or delete on public.plans for each row execute function public.log_admin_change();
create trigger announcements_audit after insert or update or delete on public.announcements for each row execute function public.log_admin_change();
create trigger poster_templates_audit after insert or update or delete on public.poster_templates for each row execute function public.log_admin_change();

-- ---------- support access: only through a logged function ----------
-- Admins no longer read agents' records directly. They use admin_support_view(), which works only
-- when the agent has turned on "Allow support access" and writes every view to audit_log.
do $$
declare t text;
begin
  foreach t in array array['sub_agents','customers','policies','claims','endorsements','leads'] loop
    execute format('drop policy if exists "own read" on public.%I', t);
    execute format('create policy "own read" on public.%I for select using (agent_id = auth.uid())', t);
  end loop;
end $$;

create or replace function public.admin_support_view(target uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare allowed boolean; result jsonb;
begin
  if not is_admin() then raise exception 'not allowed'; end if;
  select allow_support into allowed from agents where id = target;
  if not coalesce(allowed, false) then raise exception 'This agent has not turned on support access.'; end if;
  insert into audit_log (admin_id, agent_id, action, detail) values (auth.uid(), target, 'support_view', jsonb_build_object('read_only', true));
  select jsonb_build_object(
    'customers', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'type', c.type, 'name', c.name, 'mobile', c.mobile, 'email', c.email, 'city', c.extra->>'city', 'created_at', c.created_at) order by c.name)
                           from (select * from customers where agent_id = target order by name limit 2000) c), '[]'::jsonb),
    'policies', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'customer_id', p.customer_id, 'cat', p.cat, 'policy_no', p.policy_no, 'insurer', p.insurer, 'mode', p.mode,
                           'start_date', p.start_date, 'end_date', p.end_date, 'total', p.total, 'renewed_to', p.renewed_to, 'paid', p.paid) order by p.end_date)
                           from (select * from policies where agent_id = target order by end_date limit 2000) p), '[]'::jsonb),
    'leads', coalesce((select jsonb_agg(jsonb_build_object('name', l.name, 'mobile', l.mobile, 'status', l.status, 'follow_up', l.follow_up, 'created_at', l.created_at) order by l.created_at desc)
                        from (select * from leads where agent_id = target order by created_at desc limit 500) l), '[]'::jsonb),
    'claims', (select count(*) from claims where agent_id = target),
    'endorsements', (select count(*) from endorsements where agent_id = target),
    'documents', (select count(*) from documents where agent_id = target)
  ) into result;
  return result;
end $$;
revoke execute on function public.admin_support_view(uuid) from public, anon;
