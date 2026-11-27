-- SRM CARS – schema 4: walk-in rentals from the staff desk + WhatsApp return reminders.
-- Run after schema.sql, schema-2.sql and schema-3.sql (Supabase → SQL Editor → paste → Run). Safe to run twice.
--
-- A walk-in rental is a normal booking with source = 'walkin': no app account, just the renter's name and phone.
-- Because it is a booking it blocks the car for those dates, shows "Rented · back …" in the app, and counts in monthly sales.

alter table public.bookings alter column customer_id drop not null;
alter table public.bookings
  add column if not exists source       text not null default 'app',
  add column if not exists walkin_name  text,
  add column if not exists walkin_phone text,
  add column if not exists walkin_lang  text not null default 'ku',   -- language of the WhatsApp reminders
  add column if not exists reminded_at  timestamptz;                  -- last WhatsApp reminder sent by staff

do $$ begin
  alter table public.bookings add constraint bookings_source check (source in ('app', 'walkin'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.bookings add constraint bookings_has_renter check (
    (source = 'app' and customer_id is not null) or
    (source = 'walkin' and coalesce(trim(walkin_name), '') <> '' and coalesce(trim(walkin_phone), '') <> ''));
exception when duplicate_object then null; end $$;

-- Staff rent a car out to a walk-in customer, from now until p_ends.
-- The booking is priced and checked like any other (no double booking), then handed over straight away,
-- which marks the car as rented. p_total lets staff type the agreed price.
create or replace function public.staff_rent_out(
  p_car bigint, p_name text, p_phone text, p_lang text, p_ends timestamptz, p_total numeric default null, p_note text default null
) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  if not public.is_staff() then raise exception 'Only SRM CARS staff can rent out cars.'; end if;
  if coalesce(trim(p_name), '') = '' or coalesce(trim(p_phone), '') = '' then raise exception 'Add the name and phone number.'; end if;
  if p_ends <= now() + interval '30 minutes' then raise exception 'Pick a return time later than now.'; end if;

  insert into public.bookings (customer_id, car_id, starts_at, ends_at, occasion, pickup_place, total,
                               source, walkin_name, walkin_phone, walkin_lang, damage_notes)
  values (null, p_car, now(), p_ends, 'Self-drive', 'Office', 0,
          'walkin', trim(p_name), trim(p_phone), coalesce(nullif(p_lang, ''), 'ku'), coalesce(p_note, ''))
  returning id into v_id;

  update public.bookings
     set status = 'active', total = coalesce(p_total, total)
   where id = v_id;
  return v_id;
end $$;
revoke all on function public.staff_rent_out(bigint, text, text, text, timestamptz, numeric, text) from public, anon;
grant execute on function public.staff_rent_out(bigint, text, text, text, timestamptz, numeric, text) to authenticated;
