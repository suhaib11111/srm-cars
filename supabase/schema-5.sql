-- SRM CARS – schema 5 (after schema-4.sql): desk rentals for signed-up customers + in-app messages from the office.
-- Safe to run twice.

-- 1) Staff can rent a car to a customer who already has the app (p_customer).
--    The rental is linked to their account, so it shows in their app and the return reminders arrive in the app.
--    Name, phone and language come from their profile unless staff type others.
drop function if exists public.staff_rent_out(bigint, text, text, text, timestamptz, numeric, text);
create or replace function public.staff_rent_out(
  p_car bigint, p_name text, p_phone text, p_lang text, p_ends timestamptz,
  p_total numeric default null, p_note text default null, p_customer uuid default null
) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint; v_name text; v_phone text; v_lang text;
begin
  if not public.is_staff() then raise exception 'Only SRM CARS staff can rent out cars.'; end if;
  if p_customer is not null then
    select full_name, phone, language into v_name, v_phone, v_lang from public.profiles where id = p_customer;
    if not found then raise exception 'That customer was not found.'; end if;
  end if;
  v_name := coalesce(nullif(trim(p_name), ''), v_name);
  v_phone := coalesce(nullif(trim(p_phone), ''), v_phone);
  if coalesce(trim(v_name), '') = '' or coalesce(trim(v_phone), '') = '' then raise exception 'Add the name and phone number.'; end if;
  if p_ends <= now() + interval '30 minutes' then raise exception 'Pick a return time later than now.'; end if;

  insert into public.bookings (customer_id, car_id, starts_at, ends_at, occasion, pickup_place, total,
                               source, walkin_name, walkin_phone, walkin_lang, damage_notes)
  values (p_customer, p_car, now(), p_ends, 'Self-drive', 'Office', 0,
          'walkin', v_name, v_phone, coalesce(nullif(p_lang, ''), v_lang, 'ku'), coalesce(p_note, ''))
  returning id into v_id;

  update public.bookings set status = 'active', total = coalesce(p_total, total) where id = v_id;
  return v_id;
end $$;
revoke all on function public.staff_rent_out(bigint, text, text, text, timestamptz, numeric, text, uuid) from public, anon;
grant execute on function public.staff_rent_out(bigint, text, text, text, timestamptz, numeric, text, uuid) to authenticated;

-- 2) In-app messages from the office (e.g. "please return the car by …"), shown in the customer's Notifications.
--    kind 'return_reminder' is written in the customer's own language by the app (data: car, ends_at).
create table if not exists public.notices (
  id          bigint generated always as identity primary key,
  customer_id uuid not null references public.profiles(id) on delete cascade,
  booking_id  bigint references public.bookings(id) on delete set null,
  kind        text not null default 'message' check (kind in ('return_reminder', 'message')),
  data        jsonb not null default '{}',
  title       text,
  body        text,
  sent_by     uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  read_at     timestamptz
);
create index if not exists notices_customer on public.notices (customer_id, created_at desc);
alter table public.notices enable row level security;
drop policy if exists "own or staff read notices" on public.notices;
drop policy if exists "staff send notices" on public.notices;
drop policy if exists "customer marks own read" on public.notices;
create policy "own or staff read notices" on public.notices for select using (customer_id = auth.uid() or public.is_staff());
create policy "staff send notices"        on public.notices for insert with check (public.is_staff());
create policy "customer marks own read"   on public.notices for update using (customer_id = auth.uid()) with check (customer_id = auth.uid());
revoke update on public.notices from authenticated, anon;
grant update (read_at) on public.notices to authenticated;
