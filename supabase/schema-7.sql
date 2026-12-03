-- SRM CARS – schema 7 (after schema-6.sql): notifications on the customer's phone.
-- Run in Supabase → SQL Editor. Safe to run twice.
-- Needs the "push" edge function (supabase/functions/push) and its secret VAPID_PRIVATE_KEY.

-- 1) Phones that said "Allow notifications" (one row per phone/browser)
create table if not exists public.push_subscriptions (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  endpoint    text not null unique,
  p256dh      text not null,
  auth        text not null,
  user_agent  text,
  created_at  timestamptz not null default now()
);
create index if not exists push_subscriptions_user on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
drop policy if exists "own phones" on public.push_subscriptions;
create policy "own phones" on public.push_subscriptions for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- save (or move) this phone to the signed-in account – a phone belongs to whoever uses it now
create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_ua text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, p_ua)
  on conflict (endpoint) do update
    set user_id = auth.uid(), p256dh = excluded.p256dh, auth = excluded.auth, user_agent = excluded.user_agent, created_at = now();
end $$;
revoke all on function public.save_push_subscription(text, text, text, text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text, text) to authenticated;

-- 2) Timer: every 30 minutes ask the "push" function to send the return reminders that are due
--    (every 3 hours in the last week before the return; the function stays quiet 23:00–08:00 Erbil time)
create extension if not exists pg_cron;
create extension if not exists pg_net;

do $$ begin
  if exists (select 1 from cron.job where jobname = 'srm-return-reminders') then
    perform cron.unschedule('srm-return-reminders');
  end if;
end $$;

select cron.schedule('srm-return-reminders', '*/30 * * * *', $job$
  select net.http_post(
    url     := 'https://ilpcfvgsfafkrdcqlfhn.supabase.co/functions/v1/push',
    headers := '{"Content-Type": "application/json"}'::jsonb,
    body    := '{"type": "tick"}'::jsonb,
    timeout_milliseconds := 30000 -- a slow start takes more than the usual 5 seconds
  )
$job$);
