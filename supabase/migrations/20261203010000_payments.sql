-- PolicyDesk — website payments (Razorpay: UPI, GPay, PhonePe, cards, netbanking)
-- Agents pay on the PolicyDesk website, never inside the phone app, so the app stays within
-- Google Play and App Store billing rules. A verified payment extends the agent's plan automatically.

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references public.agents on delete cascade,
  plan_code text not null references public.plans(code),
  amount_inr numeric not null,
  razorpay_order_id text not null unique,
  razorpay_payment_id text unique,
  status text not null default 'created' check (status in ('created', 'paid', 'failed')),
  plan_expires_after timestamptz,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
create index on public.payments (agent_id, created_at desc);
alter table public.payments enable row level security;
create policy "payments read" on public.payments for select using (agent_id = auth.uid() or is_admin());
-- no insert/update policies: only server functions (service role) write payments

-- plan changes are allowed for admins and for activate_payment (which sets a transaction-only flag),
-- never for the agent themselves
create or replace function public.agents_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if current_setting('policydesk.payment', true) = 'on' then
    null; -- verified payment: allow the plan change
  elsif not is_admin() then
    new.plan := old.plan; new.plan_expires_at := old.plan_expires_at; new.status := old.status;
  elsif is_admin() and (new.plan is distinct from old.plan or new.plan_expires_at is distinct from old.plan_expires_at or new.status is distinct from old.status) then
    insert into audit_log (admin_id, agent_id, action, detail)
    values (auth.uid(), old.id, 'account_change', jsonb_build_object('plan', new.plan, 'expires', new.plan_expires_at, 'status', new.status));
  end if;
  new.updated_at := now();
  return new;
end $$;

-- mark an order paid and extend the plan; safe to call twice (webhook + browser callback)
create or replace function public.activate_payment(order_id text, payment_id text) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare p payments; m int; base timestamptz; exp timestamptz;
begin
  select * into p from payments where razorpay_order_id = order_id for update;
  if not found then raise exception 'unknown order %', order_id; end if;
  if p.status = 'paid' then return p.plan_expires_after; end if;
  select months into m from plans where code = p.plan_code;
  select greatest(plan_expires_at, now()) into base from agents where id = p.agent_id;
  exp := base + make_interval(months => m);
  perform set_config('policydesk.payment', 'on', true);
  update agents set plan = p.plan_code, plan_expires_at = exp where id = p.agent_id;
  perform set_config('policydesk.payment', 'off', true);
  update payments set status = 'paid', razorpay_payment_id = payment_id, paid_at = now(), plan_expires_after = exp where id = p.id;
  return exp;
end $$;
revoke execute on function public.activate_payment(text, text) from public, anon, authenticated;
