-- SRM CARS – the whole database in ONE file, for a NEW, empty Supabase project.
-- Supabase → SQL Editor → New query → paste this whole file → Run. Run it once, on an empty project.
--
-- It is schema.sql, schema-2.sql … schema-13.sql joined in the order they were applied to the live project.
-- The live project already has all of them: don't run this file there.
-- When a new schema-N.sql is added, it is also appended at the end of this file.
--
-- Not included:
--   · car data (seed-fleet.sql, add-*.sql, land-cruiser-2022.sql, sunny-2025.sql) – run those after, if you want the cars
--   · the "push" edge function and its secret VAPID_PRIVATE_KEY (see DEPLOY.md)
-- In a new project, change the project address in part 7 (the timer calls …supabase.co/functions/v1/push).


-- ════════════════════════════════════════════════════════════════════════════════════════════════════
-- PART 1 of 13: schema.sql
-- ════════════════════════════════════════════════════════════════════════════════════════════════════

-- Drivo car rental – Supabase database setup
-- Run this whole file once in Supabase → SQL Editor → New query → Run.

create extension if not exists btree_gist;

-- ───────────── PEOPLE ─────────────
create table public.profiles (
  id          uuid primary key references auth.users on delete cascade,
  full_name   text,
  phone       text,
  language    text not null default 'en',          -- en, ku, ar, tr, fa, de, fr
  role        text not null default 'customer'
              check (role in ('customer','driver','staff','manager','owner')),
  blocked     boolean not null default false,
  created_at  timestamptz not null default now()
);

-- Create a profile automatically when someone signs up
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, new.raw_user_meta_data->>'full_name');
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Role helpers (used by the security rules below)
create function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;
create function public.is_staff() returns boolean
language sql stable as $$ select coalesce(public.my_role() in ('driver','staff','manager','owner'), false) $$;
create function public.is_manager() returns boolean
language sql stable as $$ select coalesce(public.my_role() in ('manager','owner'), false) $$;

-- ───────────── CARS ─────────────
create table public.cars (
  id             bigint generated always as identity primary key,
  name           text not null,                    -- "Toyota Camry 2024"
  plate          text unique,
  type           text,                             -- Sedan, SUV, Luxury, Van, Economy
  gearbox        text check (gearbox in ('Automatic','Manual')),
  seats          int,
  fuel           text,
  price_per_day  numeric(10,2) not null check (price_per_day > 0),
  status         text not null default 'available'
                 check (status in ('available','rented','maintenance')),
  occasions      text[] not null default '{}',     -- {Wedding, Airport, Self-drive, ...}
  photos         text[] not null default '{}',     -- paths in the car-photos bucket
  created_at     timestamptz not null default now()
);

-- ───────────── BOOKINGS ─────────────
create table public.bookings (
  id             bigint generated always as identity primary key,
  customer_id    uuid not null references public.profiles(id),
  car_id         bigint not null references public.cars(id),
  starts_at      timestamptz not null,
  ends_at        timestamptz not null,
  occasion       text,
  pickup_place   text,
  delivery       boolean not null default false,
  total          numeric(10,2) not null,
  deposit        numeric(10,2) not null default 200,
  status         text not null default 'pending'
                 check (status in ('pending','confirmed','active','completed','cancelled')),
  -- filled by staff at handover / return
  fuel_out       text, km_out int, fuel_in text, km_in int,
  damage_notes   text, extra_charges numeric(10,2) default 0,
  created_at     timestamptz not null default now(),
  check (ends_at > starts_at),
  -- The database itself refuses double bookings of the same car
  exclude using gist (car_id with =, tstzrange(starts_at, ends_at) with &&)
    where (status in ('pending','confirmed','active'))
);
create index on public.bookings (starts_at);
create index on public.bookings (customer_id);

-- ───────────── DOCUMENTS (ID + licence photos) ─────────────
create table public.documents (
  id           bigint generated always as identity primary key,
  customer_id  uuid not null references public.profiles(id) on delete cascade,
  kind         text not null check (kind in ('id_front','id_back','licence_front','licence_back')),
  path         text not null,                      -- path in the private documents bucket
  verified     boolean not null default false,
  uploaded_at  timestamptz not null default now(),
  unique (customer_id, kind)
);

-- ───────────── REMINDERS (what was sent, so nothing is sent twice) ─────────────
create table public.reminders (
  id          bigint generated always as identity primary key,
  booking_id  bigint not null references public.bookings(id) on delete cascade,
  kind        text not null check (kind in ('pickup_1d','return_24h','return_2h','late_30m')),
  sent_at     timestamptz not null default now(),
  unique (booking_id, kind)
);

-- ───────────── MONTHLY SALES (for the admin Sales page) ─────────────
create view public.monthly_sales with (security_invoker = true) as
select date_trunc('month', starts_at)                       as month,
       count(*)                                             as rentals,
       sum(extract(epoch from (ends_at - starts_at)) / 86400)::int as days_rented,
       sum(total)                                           as sales
from public.bookings
where status in ('active','completed')
group by 1
order by 1 desc;

-- ───────────── SECURITY (Row Level Security) ─────────────
alter table public.profiles  enable row level security;
alter table public.cars      enable row level security;
alter table public.bookings  enable row level security;
alter table public.documents enable row level security;
alter table public.reminders enable row level security;

-- Profiles: you see yourself; staff see everyone. Customers can't change their own role or block flag.
create policy "read own or staff"   on public.profiles for select using (id = auth.uid() or public.is_staff());
create policy "update own"          on public.profiles for update using (id = auth.uid());
create policy "managers update all" on public.profiles for update using (public.is_manager());
revoke update (role, blocked) on public.profiles from authenticated;

-- Cars: everyone (even logged-out visitors) can browse; only managers edit.
create policy "anyone reads cars" on public.cars for select using (true);
create policy "managers edit cars" on public.cars for all using (public.is_manager()) with check (public.is_manager());

-- Bookings: customers see and create their own (always as pending); staff see and update all.
create policy "read own or staff" on public.bookings for select using (customer_id = auth.uid() or public.is_staff());
create policy "customer creates pending" on public.bookings for insert
  with check (customer_id = auth.uid() and status = 'pending'
              and not exists (select 1 from public.profiles where id = auth.uid() and blocked));
create policy "customer cancels own" on public.bookings for update
  using (customer_id = auth.uid() and status = 'pending') with check (status = 'cancelled');
create policy "staff update bookings" on public.bookings for update using (public.is_staff());

-- Documents: customers upload/see their own; staff see all and can verify.
create policy "read own or staff" on public.documents for select using (customer_id = auth.uid() or public.is_staff());
create policy "upload own"        on public.documents for insert with check (customer_id = auth.uid());
create policy "replace own"       on public.documents for update using (customer_id = auth.uid() or public.is_staff());

create policy "staff read reminders" on public.reminders for select using (public.is_staff());

-- ───────────── FILE STORAGE ─────────────
insert into storage.buckets (id, name, public) values
  ('car-photos', 'car-photos', true),     -- public: shown in the app
  ('documents',  'documents',  false)     -- private: ID + licence photos
on conflict (id) do nothing;

-- Car photos: anyone can view, only managers upload
create policy "public car photos" on storage.objects for select using (bucket_id = 'car-photos');
create policy "managers upload car photos" on storage.objects for insert
  with check (bucket_id = 'car-photos' and public.is_manager());

-- Documents: each customer uploads into a folder named with their user id: <user-id>/id_front.jpg
create policy "upload own documents" on storage.objects for insert
  with check (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "read own documents or staff" on storage.objects for select
  using (bucket_id = 'documents' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_staff()));

-- After you sign up yourself, make yourself the owner (replace the email):
-- update public.profiles set role = 'owner'
-- where id = (select id from auth.users where email = 'you@example.com');


-- ════════════════════════════════════════════════════════════════════════════════════════════════════
-- PART 2 of 13: schema-2.sql
-- ════════════════════════════════════════════════════════════════════════════════════════════════════

-- SRM CARS – database part 2. Run AFTER schema.sql (Supabase → SQL Editor → New query → Run).
-- Adds: extras, promo codes, saved cars, extend requests, reviews, settings,
-- server-side prices (customers can't change their own total) and safer permissions.

-- ───────────── SECURITY FIX ─────────────
-- In schema.sql, "revoke update (role, blocked)" has no effect, because Supabase grants
-- UPDATE on the whole table and a column revoke can't take that back. So a customer could
-- make themselves owner. Fix: take away table-wide UPDATE and give back only safe columns.
revoke update on public.profiles from authenticated, anon;
alter table public.profiles add column if not exists email text;
alter table public.profiles add column if not exists on_shift boolean not null default false;
grant update (full_name, phone, language, on_shift) on public.profiles to authenticated;

update public.profiles p set email = u.email from auth.users u where u.id = p.id and p.email is null;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, email)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'), new.email)
  on conflict (id) do nothing;
  return new;
end $$;

-- Documents: customers may replace their photos, but never mark them "verified" themselves
revoke update on public.documents from authenticated, anon;
grant update (customer_id, kind, path, uploaded_at) on public.documents to authenticated;
create or replace function public.documents_reset() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_staff() then new.verified := false; new.uploaded_at := now(); end if;
  return new;
end $$;
create trigger documents_reset before update on public.documents for each row execute function public.documents_reset();

create or replace function public.verify_documents(p_customer uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_staff() then raise exception 'Only staff can verify documents.'; end if;
  update public.documents set verified = true where customer_id = p_customer;
end $$;

-- Re-uploading a document photo needs UPDATE on the file too
create policy "replace own documents" on storage.objects for update
  using (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "managers change car photos" on storage.objects for update using (bucket_id = 'car-photos' and public.is_manager());
create policy "managers delete car photos" on storage.objects for delete using (bucket_id = 'car-photos' and public.is_manager());

-- Roles and blocking only through these checks (managers block; only the owner hands out manager/owner)
create or replace function public.set_role(p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = public as $$
declare target text;
begin
  if not public.is_manager() then raise exception 'Only managers can change roles.'; end if;
  if p_user = auth.uid() then raise exception 'You cannot change your own role.'; end if;
  select role into target from public.profiles where id = p_user;
  if (p_role in ('manager','owner') or target in ('manager','owner')) and public.my_role() <> 'owner' then
    raise exception 'Only the owner can add or change managers.';
  end if;
  update public.profiles set role = p_role where id = p_user;
end $$;

create or replace function public.set_blocked(p_user uuid, p_blocked boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_manager() then raise exception 'Only managers can block customers.'; end if;
  update public.profiles set blocked = p_blocked where id = p_user and role = 'customer';
end $$;

-- ───────────── BOOKINGS: more details ─────────────
alter table public.bookings
  add column if not exists address        text,
  add column if not exists extras         text[] not null default '{}',
  add column if not exists promo_code     text,
  add column if not exists discount       numeric(10,2) not null default 0,
  add column if not exists free_day       boolean not null default false,
  add column if not exists details        jsonb not null default '{}',
  add column if not exists confirmed_at   timestamptz,
  add column if not exists handed_over_at timestamptz,
  add column if not exists returned_at    timestamptz;

-- ───────────── EXTRAS (add-ons) ─────────────
create table public.extras (
  id      text primary key,
  name    text not null,
  note    text,
  price   numeric(10,2) not null check (price >= 0),
  per     text not null check (per in ('day','once')),
  active  boolean not null default true,
  sort    int not null default 0
);
insert into public.extras (id, name, note, price, per, sort) values
  ('deco',   'Wedding decoration', 'Ribbons + fresh flowers, ready at pick-up', 25, 'once', 1),
  ('seat',   'Child seat',         'For kids 1–4 years',                         3, 'day',  2),
  ('driver', 'Extra driver',       'Add one more licensed driver',               5, 'day',  3),
  ('ins',    'Full insurance',     'Deposit drops from $200 to $50',             8, 'day',  4);

-- ───────────── PROMO CODES ─────────────
create table public.promo_codes (
  code         text primary key check (code = upper(code)),
  title        text not null,
  description  text,
  kind         text not null check (kind in ('percent','free_day')),
  value        numeric not null check (value > 0),   -- percent off, or number of free days
  occasion     text,                                 -- only for this occasion (e.g. Wedding)
  min_days     int,
  first_only   boolean not null default false,
  valid_until  timestamptz,
  active       boolean not null default true,
  created_at   timestamptz not null default now()
);
insert into public.promo_codes (code, title, description, kind, value, occasion, min_days, first_only, active) values
  ('WEDDING10', '10% off wedding cars', 'Any car booked for a wedding, decoration included', 'percent', 10, 'Wedding', null, false, true),
  ('WEEKEND3',  '3 days for the price of 2', 'Keep the car 3 days, pay for 2', 'free_day', 1, null, 3, false, true),
  ('FIRST15',   '15% off your first rental', 'For new customers only', 'percent', 15, null, null, true, false);

-- ───────────── SETTINGS ─────────────
create table public.app_settings (key text primary key, value jsonb not null);
insert into public.app_settings values ('loyalty', 'true');

-- ───────────── SAVED CARS ─────────────
create table public.saved_cars (
  customer_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  car_id      bigint not null references public.cars(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (customer_id, car_id)
);

-- ───────────── EXTEND REQUESTS ─────────────
create table public.extensions (
  id           bigint generated always as identity primary key,
  booking_id   bigint not null references public.bookings(id) on delete cascade,
  days         int not null check (days between 1 and 30),
  new_ends_at  timestamptz not null,
  price        numeric(10,2) not null,
  status       text not null default 'pending' check (status in ('pending','approved','declined')),
  created_at   timestamptz not null default now(),
  decided_at   timestamptz
);
create index on public.extensions (booking_id);

-- ───────────── REVIEWS ─────────────
create table public.reviews (
  id           bigint generated always as identity primary key,
  booking_id   bigint not null unique references public.bookings(id) on delete cascade,
  customer_id  uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  car_id       bigint not null references public.cars(id) on delete cascade,
  author       text,                                   -- first name, filled in automatically
  rating       int not null check (rating between 1 and 5),
  tags         text[] not null default '{}',
  comment      text check (char_length(comment) <= 500),
  hidden       boolean not null default false,
  reply        text,
  created_at   timestamptz not null default now()
);
create index on public.reviews (car_id);

-- ───────────── PRICES ARE COMPUTED BY THE DATABASE ─────────────
create or replace function public.days_between(a timestamptz, b timestamptz) returns int
language sql immutable as $$ select greatest(1, ceil(extract(epoch from (b - a)) / 86400 - 0.000001)::int) $$;

create or replace function public.price_booking() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  ppd numeric; d int; sub numeric; disc numeric := 0; p public.promo_codes; done_days int; used int; loyal boolean;
begin
  select price_per_day into ppd from public.cars where id = new.car_id and status <> 'maintenance';
  if ppd is null then raise exception 'This car is not available.'; end if;
  if new.starts_at < now() - interval '1 hour' then raise exception 'Pick a pick-up time in the future.'; end if;
  d := public.days_between(new.starts_at, new.ends_at);
  sub := d * ppd
       + coalesce((select sum(case when per = 'day' then price * d else price end) from public.extras where active and id = any(new.extras)), 0)
       + case when new.delivery then 10 else 0 end;

  if new.free_day then   -- loyalty: every 5th rented day is free
    select coalesce(sum(public.days_between(starts_at, ends_at)), 0) into done_days
      from public.bookings where customer_id = new.customer_id and status = 'completed';
    select count(*) into used from public.bookings where customer_id = new.customer_id and free_day and status <> 'cancelled';
    select coalesce((value #>> '{}')::boolean, true) into loyal from public.app_settings where key = 'loyalty';
    if coalesce(loyal, true) and done_days / 5 - used >= 1 then sub := sub - ppd; else new.free_day := false; end if;
  end if;

  if new.promo_code is not null then
    select * into p from public.promo_codes
     where code = upper(new.promo_code) and active and (valid_until is null or valid_until > now())
       and (occasion is null or occasion = new.occasion) and (min_days is null or d >= min_days)
       and (not first_only or not exists (select 1 from public.bookings where customer_id = new.customer_id and status = 'completed'));
    if not found then new.promo_code := null;
    elsif p.kind = 'percent' then new.promo_code := p.code; disc := round(sub * p.value / 100);
    else new.promo_code := p.code; disc := least(ppd * p.value, sub);
    end if;
  end if;

  new.discount := disc;
  new.total := greatest(0, sub - disc);
  new.deposit := case when 'ins' = any(new.extras) then 50 else 200 end;
  new.status := 'pending';
  new.confirmed_at := null; new.handed_over_at := null; new.returned_at := null;
  return new;
end $$;
create trigger price_booking before insert on public.bookings for each row execute function public.price_booking();

-- Status changes: remember when, and keep the car's status in step
create or replace function public.booking_status_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status then
    if new.status = 'confirmed' then new.confirmed_at := now(); end if;
    if new.status = 'active' then new.handed_over_at := now(); update public.cars set status = 'rented' where id = new.car_id; end if;
    if new.status = 'completed' then
      new.returned_at := now();
      update public.cars set status = 'available' where id = new.car_id and status = 'rented';
    end if;
  end if;
  return new;
end $$;
create trigger booking_status_change before update on public.bookings for each row execute function public.booking_status_change();

-- Extend requests: the database sets the new return time and the price, and checks the car is free
create or replace function public.price_extension() returns trigger
language plpgsql security definer set search_path = public as $$
declare b public.bookings; ppd numeric; per_day numeric;
begin
  select * into b from public.bookings where id = new.booking_id;
  if b.id is null or (b.customer_id <> auth.uid() and not public.is_staff()) then raise exception 'Booking not found.'; end if;
  if b.status not in ('confirmed','active') then raise exception 'Only a current booking can be extended.'; end if;
  if exists (select 1 from public.extensions where booking_id = b.id and status = 'pending') then
    raise exception 'You already asked to extend. Wait for the office.';
  end if;
  new.new_ends_at := b.ends_at + make_interval(days => new.days);
  if exists (select 1 from public.bookings o where o.car_id = b.car_id and o.id <> b.id
               and o.status in ('pending','confirmed','active') and o.starts_at < new.new_ends_at and o.ends_at > b.ends_at) then
    raise exception 'The car is booked by someone else on those days.';
  end if;
  select price_per_day into ppd from public.cars where id = b.car_id;
  select coalesce(sum(price), 0) into per_day from public.extras where per = 'day' and id = any(b.extras);
  new.price := new.days * (ppd + per_day);
  new.status := 'pending'; new.decided_at := null;
  return new;
end $$;
create trigger price_extension before insert on public.extensions for each row execute function public.price_extension();

create or replace function public.decide_extension(p_id bigint, p_approve boolean) returns void
language plpgsql security definer set search_path = public as $$
declare e public.extensions;
begin
  if not public.is_manager() then raise exception 'Only managers can approve extensions.'; end if;
  select * into e from public.extensions where id = p_id and status = 'pending';
  if e.id is null then raise exception 'This request was already handled.'; end if;
  update public.extensions set status = case when p_approve then 'approved' else 'declined' end, decided_at = now() where id = p_id;
  if p_approve then
    update public.bookings set ends_at = e.new_ends_at, total = total + e.price where id = e.booking_id;
  end if;
end $$;

-- Reviews: fill in the first name, only after a completed trip
create or replace function public.review_author() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.bookings where id = new.booking_id and customer_id = new.customer_id and status = 'completed' and car_id = new.car_id) then
    raise exception 'You can rate a trip after you return the car.';
  end if;
  select split_part(coalesce(full_name, ''), ' ', 1) into new.author from public.profiles where id = new.customer_id;
  return new;
end $$;
create trigger review_author before insert on public.reviews for each row execute function public.review_author();

-- Customers can edit their words, but only managers hide reviews or write the reply
create or replace function public.review_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_manager() then
    new.hidden := old.hidden; new.reply := old.reply; new.author := old.author;
    new.customer_id := old.customer_id; new.car_id := old.car_id; new.booking_id := old.booking_id;
  end if;
  return new;
end $$;
create trigger review_guard before update on public.reviews for each row execute function public.review_guard();

-- What customers may see about other people's bookings: only the busy times, never names
create or replace function public.car_busy(p_car bigint) returns table (starts_at timestamptz, ends_at timestamptz)
language sql stable security definer set search_path = public as $$
  select starts_at, ends_at from public.bookings
  where car_id = p_car and status in ('pending','confirmed','active') and ends_at > now()
$$;
create or replace function public.car_returns() returns table (car_id bigint, back timestamptz)
language sql stable security definer set search_path = public as $$
  select car_id, min(ends_at) from public.bookings where status = 'active' group by car_id
$$;
grant execute on function public.car_busy(bigint), public.car_returns() to anon, authenticated;

-- ───────────── SECURITY RULES for the new tables ─────────────
alter table public.extras       enable row level security;
alter table public.promo_codes  enable row level security;
alter table public.app_settings enable row level security;
alter table public.saved_cars   enable row level security;
alter table public.extensions   enable row level security;
alter table public.reviews      enable row level security;

create policy "anyone reads extras"    on public.extras for select using (active or public.is_manager());
create policy "managers edit extras"   on public.extras for all using (public.is_manager()) with check (public.is_manager());
create policy "anyone reads live codes" on public.promo_codes for select using (active or public.is_manager());
create policy "managers edit codes"    on public.promo_codes for all using (public.is_manager()) with check (public.is_manager());
create policy "anyone reads settings"  on public.app_settings for select using (true);
create policy "managers edit settings" on public.app_settings for all using (public.is_manager()) with check (public.is_manager());

create policy "own saved cars" on public.saved_cars for all using (customer_id = auth.uid()) with check (customer_id = auth.uid());

create policy "read own extensions or staff" on public.extensions for select
  using (public.is_staff() or exists (select 1 from public.bookings b where b.id = booking_id and b.customer_id = auth.uid()));
create policy "ask to extend own" on public.extensions for insert
  with check (exists (select 1 from public.bookings b where b.id = booking_id and b.customer_id = auth.uid()));
create policy "cancel own pending request" on public.extensions for delete
  using (status = 'pending' and exists (select 1 from public.bookings b where b.id = booking_id and b.customer_id = auth.uid()));

create policy "read visible reviews" on public.reviews for select using (not hidden or customer_id = auth.uid() or public.is_manager());
create policy "write own review"     on public.reviews for insert with check (customer_id = auth.uid());
create policy "edit own review"      on public.reviews for update using (customer_id = auth.uid()) with check (customer_id = auth.uid() and hidden = false);
create policy "managers moderate"    on public.reviews for update using (public.is_manager());

create policy "staff log reminders" on public.reminders for insert with check (public.is_staff());

-- ───────────── HARDENING (from Supabase's security check) ─────────────
alter function public.is_staff() set search_path = public;
alter function public.is_manager() set search_path = public;
alter function public.days_between(timestamptz, timestamptz) set search_path = public;
-- trigger functions are never called directly
revoke execute on function public.booking_status_change(), public.documents_reset(), public.handle_new_user(),
  public.price_booking(), public.price_extension(), public.review_author(), public.review_guard()
  from public, anon, authenticated;
-- staff/admin actions: signed-in only (they also check the role inside)
revoke execute on function public.set_role(uuid, text), public.set_blocked(uuid, boolean),
  public.decide_extension(bigint, boolean), public.verify_documents(uuid) from public, anon;
grant execute on function public.set_role(uuid, text), public.set_blocked(uuid, boolean),
  public.decide_extension(bigint, boolean), public.verify_documents(uuid) to authenticated;


-- ════════════════════════════════════════════════════════════════════════════════════════════════════
-- PART 3 of 13: schema-3.sql
-- ════════════════════════════════════════════════════════════════════════════════════════════════════

-- SRM CARS – database part 3. Run after schema.sql and schema-2.sql (SQL Editor → New query → Run).
-- 360° view photos (in order, walking around the car) and extra specs for the car page
alter table public.cars add column if not exists spin  text[] not null default '{}';
alter table public.cars add column if not exists specs jsonb  not null default '{}';

-- Business, Road trip and Birthday are no longer offered
update public.cars set occasions = array_remove(array_remove(array_remove(occasions, 'Business'), 'Road trip'), 'Birthday');

-- Specs for the sample fleet (edit any time in Admin → Cars)
update public.cars c set specs = v.specs from (values
  ('12-A 4401', '{"power":203,"topSpeed":210,"engine":"2.5L 4-cylinder"}'::jsonb),
  ('12-A 7720', '{"power":169,"topSpeed":180,"engine":"2.0L 4-cylinder"}'),
  ('12-B 1180', '{"power":187,"topSpeed":200,"engine":"2.5L 4-cylinder"}'),
  ('12-B 3307', '{"power":187,"topSpeed":200,"engine":"2.5L 4-cylinder"}'),
  ('12-C 0909', '{"power":255,"topSpeed":250,"engine":"2.0L turbo"}'),
  ('12-C 5151', '{"power":409,"topSpeed":210,"engine":"3.5L twin-turbo V6"}'),
  ('12-C 1010', '{"power":429,"topSpeed":250,"engine":"3.0L turbo inline-6"}'),
  ('12-C 6363', '{"power":577,"topSpeed":220,"engine":"4.0L twin-turbo V8"}'),
  ('12-D 6000', '{"power":409,"topSpeed":210,"engine":"3.5L twin-turbo V6"}'),
  ('12-D 3500', '{"power":302,"topSpeed":210,"engine":"3.5L V6"}'),
  ('12-E 1001', '{"power":395,"topSpeed":242,"engine":"3.0L turbo inline-6"}'),
  ('12-E 2002', '{"power":395,"topSpeed":242,"engine":"3.0L turbo inline-6"}'),
  ('12-F 5005', '{"power":375,"topSpeed":250,"engine":"3.0L turbo inline-6"}'),
  ('12-F 5050', '{"power":248,"topSpeed":250,"engine":"2.0L turbo"}'),
  ('12-G 6200', '{"power":400,"topSpeed":210,"engine":"5.6L V8"}')
) as v(plate, specs) where c.plate = v.plate;


-- ════════════════════════════════════════════════════════════════════════════════════════════════════
-- PART 4 of 13: schema-4.sql
-- ════════════════════════════════════════════════════════════════════════════════════════════════════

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


-- ════════════════════════════════════════════════════════════════════════════════════════════════════
-- PART 5 of 13: schema-5.sql
-- ════════════════════════════════════════════════════════════════════════════════════════════════════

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


-- ════════════════════════════════════════════════════════════════════════════════════════════════════
-- PART 6 of 13: schema-6.sql
-- ════════════════════════════════════════════════════════════════════════════════════════════════════

-- SRM CARS – schema 6 (after schema-5.sql): staff add cars to the menu + the owner password on the staff page.
-- Run in Supabase → SQL Editor. Safe to run twice.

-- ───────────── 1) Staff (and the owner) can add cars to the menu and edit them ─────────────
drop policy if exists "managers edit cars" on public.cars;
drop policy if exists "staff add cars" on public.cars;
drop policy if exists "staff edit cars" on public.cars;
drop policy if exists "managers delete cars" on public.cars;
create policy "staff add cars"       on public.cars for insert with check (public.is_staff());
create policy "staff edit cars"      on public.cars for update using (public.is_staff()) with check (public.is_staff());
create policy "managers delete cars" on public.cars for delete using (public.is_manager());

drop policy if exists "staff upload car photos" on storage.objects;
drop policy if exists "staff change car photos" on storage.objects;
create policy "staff upload car photos" on storage.objects for insert with check (bucket_id = 'car-photos' and public.is_staff());
create policy "staff change car photos" on storage.objects for update using (bucket_id = 'car-photos' and public.is_staff());

-- ───────────── 2) Owner password ─────────────
-- The office iPad is signed in with a staff account. Typing the owner password unlocks the owner tools on that
-- account for 4 hours (or until "Lock"). The password is stored hashed (bcrypt) in a table nobody can read;
-- only the functions below use it. 5 wrong tries block it for 15 minutes.
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.owner_secret (
  id            int primary key default 1 check (id = 1),
  hash          text not null,
  fails         int not null default 0,
  blocked_until timestamptz,
  updated_at    timestamptz not null default now()
);
alter table public.owner_secret enable row level security;   -- no policies on purpose: not readable from the app

create table if not exists public.owner_unlocks (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  until   timestamptz not null
);
alter table public.owner_unlocks enable row level security;  -- no policies on purpose

create or replace function public.owner_unlocked() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.owner_unlocks where user_id = auth.uid() and until > now())
$$;

-- "manager rights" = manager, owner, or a staff account the owner unlocked with the password
create or replace function public.is_manager() returns boolean
language sql stable set search_path = public as $$
  select coalesce(public.my_role() in ('manager', 'owner'), false) or (public.is_staff() and public.owner_unlocked())
$$;

-- changing managers needs the owner (or the owner password)
create or replace function public.set_role(p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = public as $$
declare target text;
begin
  if not public.is_manager() then raise exception 'Only managers can change roles.'; end if;
  if p_user = auth.uid() then raise exception 'You cannot change your own role.'; end if;
  select role into target from public.profiles where id = p_user;
  if (p_role in ('manager','owner') or target in ('manager','owner')) and public.my_role() <> 'owner' and not public.owner_unlocked() then
    raise exception 'Only the owner can add or change managers.';
  end if;
  update public.profiles set role = p_role where id = p_user;
end $$;

-- The owner sets the password (signed in with the owner account), or changes it on an unlocked iPad with the old one
create or replace function public.set_owner_password(p_new text, p_old text default null) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare h text;
begin
  if length(coalesce(p_new, '')) < 6 then raise exception 'Use at least 6 characters.'; end if;
  select hash into h from public.owner_secret where id = 1;
  if public.my_role() is distinct from 'owner' then
    if not (public.owner_unlocked() and h is not null and h = crypt(coalesce(p_old, ''), h)) then
      raise exception 'Only the owner can set the owner password.';
    end if;
  end if;
  insert into public.owner_secret (id, hash, fails, blocked_until, updated_at)
  values (1, crypt(p_new, gen_salt('bf')), 0, null, now())
  on conflict (id) do update set hash = excluded.hash, fails = 0, blocked_until = null, updated_at = now();
end $$;

-- Unlock: returns {ok, until} or {ok:false, error}. (No exception on a wrong password, so the try is counted.)
create or replace function public.owner_unlock(p_password text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare s public.owner_secret; v_until timestamptz;
begin
  if not public.is_staff() then return jsonb_build_object('ok', false, 'error', 'Sign in with a staff account first.'); end if;
  select * into s from public.owner_secret where id = 1 for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'The owner has not set an owner password yet.'); end if;
  if s.blocked_until is not null and s.blocked_until > now() then
    return jsonb_build_object('ok', false, 'error', 'Too many wrong tries. Wait 15 minutes and try again.');
  end if;
  if s.hash <> crypt(coalesce(p_password, ''), s.hash) then
    update public.owner_secret
       set fails = s.fails + 1,
           blocked_until = case when s.fails + 1 >= 5 then now() + interval '15 minutes' else null end
     where id = 1;
    return jsonb_build_object('ok', false, 'error', case when s.fails + 1 >= 5 then 'Too many wrong tries. Wait 15 minutes and try again.' else 'Wrong owner password.' end);
  end if;
  update public.owner_secret set fails = 0, blocked_until = null where id = 1;
  v_until := now() + interval '4 hours';
  insert into public.owner_unlocks (user_id, until) values (auth.uid(), v_until)
  on conflict (user_id) do update set until = excluded.until;
  return jsonb_build_object('ok', true, 'until', v_until);
end $$;

create or replace function public.owner_lock() returns void
language sql security definer set search_path = public as $$
  delete from public.owner_unlocks where user_id = auth.uid()
$$;

create or replace function public.owner_status() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'hasPassword', exists (select 1 from public.owner_secret),
    'until', (select until from public.owner_unlocks where user_id = auth.uid() and until > now()))
$$;

revoke all on function public.set_owner_password(text, text), public.owner_unlock(text),
                       public.owner_lock(), public.owner_status() from public, anon;
grant execute on function public.set_owner_password(text, text), public.owner_unlock(text),
                          public.owner_lock(), public.owner_status() to authenticated;
-- is_manager() is used in rules that visitors also hit (reading extras, promo codes, reviews): they may run it, it just says no
grant execute on function public.owner_unlocked() to anon, authenticated;


-- ════════════════════════════════════════════════════════════════════════════════════════════════════
-- PART 7 of 13: schema-7.sql
-- ════════════════════════════════════════════════════════════════════════════════════════════════════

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


-- ════════════════════════════════════════════════════════════════════════════════════════════════════
-- PART 8 of 13: schema-8.sql
-- ════════════════════════════════════════════════════════════════════════════════════════════════════

-- SRM CARS: monthly prices + the 2025 Corolla Hybrid. Run once in the Supabase SQL Editor (safe to run again).
begin;

-- 1) Rent for a booking. From 30 days, a car with a monthly price (cars.specs monthIn / monthOut) uses it:
--    30 or 31 days = one month; days left over use the day price but never cost more than one more month.
--    Same rule as rentFor in src/lib/pricing.js.
create or replace function public.rent_price(p_ppd numeric, p_specs jsonb, p_area text, p_days int) returns numeric
language sql immutable set search_path = '' as $$
  select case when x.m is null or p_days < 30 then p_days * p_ppd
              else (p_days / 30) * x.m + least(greatest(0, p_days - (p_days / 30) * 31) * p_ppd, x.m) end
  from (select case when p_area = 'outside' then coalesce(i.o, i.c) else coalesce(i.c, i.o) end as m
        from (select nullif((p_specs->>'monthIn')::numeric, 0) as c, nullif((p_specs->>'monthOut')::numeric, 0) as o) i) x
$$;
revoke all on function public.rent_price(numeric, jsonb, text, int) from public, anon, authenticated;

-- 2) The booking total uses it (everything else in this function is unchanged)
create or replace function public.price_booking() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  sp jsonb; ppd numeric; d int; sub numeric; disc numeric := 0; p public.promo_codes; done_days int; used int; loyal boolean;
begin
  select price_per_day, specs into ppd, sp from public.cars where id = new.car_id and status <> 'maintenance';
  if ppd is null then raise exception 'This car is not available.'; end if;
  if new.starts_at < now() - interval '1 hour' then raise exception 'Pick a pick-up time in the future.'; end if;
  d := public.days_between(new.starts_at, new.ends_at);
  sub := public.rent_price(ppd, sp, new.details->>'area', d)
       + coalesce((select sum(case when per = 'day' then price * d else price end) from public.extras where active and id = any(new.extras)), 0)
       + case when new.delivery then 10 else 0 end;

  if new.free_day then   -- loyalty: every 5th rented day is free
    select coalesce(sum(public.days_between(starts_at, ends_at)), 0) into done_days
      from public.bookings where customer_id = new.customer_id and status = 'completed';
    select count(*) into used from public.bookings where customer_id = new.customer_id and free_day and status <> 'cancelled';
    select coalesce((value #>> '{}')::boolean, true) into loyal from public.app_settings where key = 'loyalty';
    if coalesce(loyal, true) and done_days / 5 - used >= 1 then sub := sub - ppd; else new.free_day := false; end if;
  end if;

  if new.promo_code is not null then
    select * into p from public.promo_codes
     where code = upper(new.promo_code) and active and (valid_until is null or valid_until > now())
       and (occasion is null or occasion = new.occasion) and (min_days is null or d >= min_days)
       and (not first_only or not exists (select 1 from public.bookings where customer_id = new.customer_id and status = 'completed'));
    if not found then new.promo_code := null;
    elsif p.kind = 'percent' then new.promo_code := p.code; disc := round(sub * p.value / 100);
    else new.promo_code := p.code; disc := least(ppd * p.value, sub);
    end if;
  end if;

  new.discount := disc;
  new.total := greatest(0, sub - disc);
  new.deposit := case when 'ins' = any(new.extras) then 50 else 200 end;
  new.status := 'pending';
  new.confirmed_at := null; new.handed_over_at := null; new.returned_at := null;
  return new;
end $$;

-- 3) Toyota Corolla: 2025, hybrid, $550 a month in the city, $650 outside
update public.cars
set name = 'Toyota Corolla 2025', fuel = 'Hybrid',
    specs = coalesce(specs, '{}'::jsonb) || '{"power": 121, "topSpeed": 180, "engine": "1.8L hybrid", "monthIn": 550, "monthOut": 650}'::jsonb
where name in ('Toyota Corolla 2023', 'Toyota Corolla 2025');

commit;


-- ════════════════════════════════════════════════════════════════════════════════════════════════════
-- PART 9 of 13: schema-9.sql
-- ════════════════════════════════════════════════════════════════════════════════════════════════════

-- SRM CARS: cars with a monthly price are rented by the month only (no daily price).
-- Run once in the Supabase SQL Editor, after schema-8.sql (safe to run again).
-- Up to 31 days = one month; extra days use cars.price_per_day but never cost more than one more month.
-- Same rule as rentFor in src/lib/pricing.js.
create or replace function public.rent_price(p_ppd numeric, p_specs jsonb, p_area text, p_days int) returns numeric
language sql immutable set search_path = '' as $$
  select case when x.m is null then p_days * p_ppd
              else greatest(1, p_days / 30) * x.m + least(greatest(0, p_days - greatest(1, p_days / 30) * 31) * p_ppd, x.m) end
  from (select case when p_area = 'outside' then coalesce(i.o, i.c) else coalesce(i.c, i.o) end as m
        from (select nullif((p_specs->>'monthIn')::numeric, 0) as c, nullif((p_specs->>'monthOut')::numeric, 0) as o) i) x
$$;
revoke all on function public.rent_price(numeric, jsonb, text, int) from public, anon, authenticated;


-- ════════════════════════════════════════════════════════════════════════════════════════════════════
-- PART 10 of 13: schema-10.sql
-- ════════════════════════════════════════════════════════════════════════════════════════════════════

-- SRM CARS – database part 10: ID and licence checked by a person, and signed contracts.
-- Run AFTER schema-9.sql (Supabase → SQL Editor → New query → Run). Safe to run more than once.
--
--  1. documents: status pending | verified | rejected, reject_reason, verified_by, verified_at.
--     Customers can only upload (always "pending"); only staff, managers and the owner decide.
--     Staff can also photograph the cards at the desk (walk-ins, or app customers who never uploaded).
--  2. contract_templates: the company's contract (PDF), one active version, old versions kept.
--  3. contracts: one signed PDF per hand-over, in the private "contracts" bucket under <booking_id>/.
--     Locked once saved: signing again adds a new version. A scanned paper contract can be added as a backup.

-- Who sits at the desk: staff, managers and the owner (not drivers)
create or replace function public.is_desk() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() in ('staff', 'manager', 'owner'), false)
$$;

-- ───────────── 1. DOCUMENTS ─────────────
alter table public.documents
  add column if not exists status        text not null default 'pending',
  add column if not exists reject_reason text,
  add column if not exists verified_by   uuid references public.profiles(id) on delete set null,
  add column if not exists verified_at   timestamptz,
  add column if not exists booking_id    bigint references public.bookings(id); -- photos taken at the desk for one rental
alter table public.documents drop constraint if exists documents_status_check;
alter table public.documents add constraint documents_status_check check (status in ('pending', 'verified', 'rejected'));
alter table public.documents alter column customer_id drop not null;          -- walk-ins have no account
alter table public.documents drop constraint if exists documents_owner_check;
alter table public.documents add constraint documents_owner_check check (customer_id is not null or booking_id is not null);
create unique index if not exists documents_booking_kind on public.documents (booking_id, kind) where booking_id is not null;
create index if not exists documents_pending on public.documents (status) where status = 'pending';

-- the photos already checked by hand keep their tick (old trigger off first, or it would undo the tick)
drop trigger if exists documents_reset on public.documents;
drop trigger if exists documents_guard on public.documents;
update public.documents set status = 'verified' where verified and status = 'pending';

-- Customers upload and replace photos; whatever they send is "pending". Nothing is verified automatically.
create or replace function public.documents_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_desk() then
    new.status := 'pending'; new.reject_reason := null; new.verified_by := null; new.verified_at := null;
    new.booking_id := null; new.uploaded_at := now();
    if tg_op = 'UPDATE' then new.customer_id := old.customer_id; new.kind := old.kind; end if;
  end if;
  new.verified := (new.status = 'verified');  -- the old column stays in step for older screens
  return new;
end $$;
create trigger documents_guard before insert or update on public.documents for each row execute function public.documents_guard();

-- Approve all photos of a customer, or reject some (or all) with a reason the customer will see
create or replace function public.review_documents(p_customer uuid, p_approve boolean, p_reason text default null, p_kinds text[] default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_desk() then raise exception 'Only staff can check documents.'; end if;
  if p_approve then
    update public.documents set status = 'verified', reject_reason = null, verified_by = auth.uid(), verified_at = now()
     where customer_id = p_customer and (p_kinds is null or kind = any(p_kinds));
  else
    if coalesce(trim(p_reason), '') = '' then raise exception 'Write why the photos are rejected.'; end if;
    update public.documents set status = 'rejected', reject_reason = trim(p_reason), verified_by = auth.uid(), verified_at = now()
     where customer_id = p_customer and (p_kinds is null or kind = any(p_kinds));
  end if;
end $$;

-- the old one-tap "verify" now goes through the same check
create or replace function public.verify_documents(p_customer uuid) returns void
language plpgsql security definer set search_path = public as $$
begin perform public.review_documents(p_customer, true); end $$;

-- Staff photographed the real cards at the desk: saved as verified by that staff member.
-- p_customer: an app customer (the photos go on their account); p_booking: a walk-in rental.
create or replace function public.desk_save_document(p_kind text, p_path text, p_customer uuid default null, p_booking bigint default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_desk() then raise exception 'Only staff can add documents.'; end if;
  if p_kind not in ('id_front', 'id_back', 'licence_front', 'licence_back') then raise exception 'Unknown document.'; end if;
  if p_customer is not null then
    insert into public.documents (customer_id, kind, path, status, verified_by, verified_at)
    values (p_customer, p_kind, p_path, 'verified', auth.uid(), now())
    on conflict (customer_id, kind) do update
      set path = excluded.path, status = 'verified', reject_reason = null, verified_by = auth.uid(), verified_at = now(), uploaded_at = now();
  elsif p_booking is not null then
    delete from public.documents where booking_id = p_booking and kind = p_kind;
    insert into public.documents (booking_id, kind, path, status, verified_by, verified_at)
    values (p_booking, p_kind, p_path, 'verified', auth.uid(), now());
  else
    raise exception 'Say whose card this is.';
  end if;
end $$;

-- staff may store desk photos in the private documents bucket (customers still only in their own folder)
drop policy if exists "desk uploads documents" on storage.objects;
create policy "desk uploads documents" on storage.objects for insert
  with check (bucket_id = 'documents' and public.is_desk());

-- ───────────── 2 + 3. CONTRACTS ─────────────
insert into storage.buckets (id, name, public) values ('contracts', 'contracts', false) on conflict (id) do nothing;

create table if not exists public.contract_templates (
  id           bigint generated always as identity primary key,
  version      int not null unique,
  title        text not null,
  path         text not null,                        -- templates/<file>.pdf in the contracts bucket
  pages        int,
  active       boolean not null default false,
  uploaded_by  uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at   timestamptz not null default now()
);
create unique index if not exists contract_templates_one_active on public.contract_templates (active) where active;

create or replace function public.contract_template_number() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.version := coalesce((select max(version) from public.contract_templates), 0) + 1;
  new.uploaded_by := auth.uid(); new.created_at := now(); new.active := false;
  return new;
end $$;
drop trigger if exists contract_template_number on public.contract_templates;
create trigger contract_template_number before insert on public.contract_templates for each row execute function public.contract_template_number();

-- one version is the active one; the others are kept
create or replace function public.set_active_contract(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_manager() then raise exception 'Only the manager or the owner can change the contract.'; end if;
  if not exists (select 1 from public.contract_templates where id = p_id) then raise exception 'Contract not found.'; end if;
  update public.contract_templates set active = false where active and id <> p_id;
  update public.contract_templates set active = true where id = p_id;
end $$;

create table if not exists public.contracts (
  id                bigint generated always as identity primary key,
  booking_id        bigint not null references public.bookings(id),
  version           int not null,
  kind              text not null default 'signed' check (kind in ('signed', 'scan')),  -- scan = paper contract, as a backup
  template_version  int,
  pdf_path          text not null unique,          -- <booking_id>/v<version>-....pdf in the contracts bucket
  signed_at         timestamptz not null default now(),
  signed_by_staff   uuid default auth.uid() references public.profiles(id) on delete set null,
  staff_name        text,
  unique (booking_id, version)
);
create index if not exists contracts_booking on public.contracts (booking_id);

create or replace function public.contract_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if split_part(new.pdf_path, '/', 1) <> new.booking_id::text then raise exception 'The file must be in the booking''s folder.'; end if;
  new.version := coalesce((select max(version) from public.contracts where booking_id = new.booking_id), 0) + 1;
  new.signed_at := now(); new.signed_by_staff := auth.uid();
  select coalesce(nullif(full_name, ''), email) into new.staff_name from public.profiles where id = auth.uid();
  return new;
end $$;
drop trigger if exists contract_stamp on public.contracts;
create trigger contract_stamp before insert on public.contracts for each row execute function public.contract_stamp();

-- signed contracts never change
create or replace function public.contract_locked() returns trigger
language plpgsql as $$ begin raise exception 'A signed contract cannot be changed. Sign again to make a new version.'; end $$;
drop trigger if exists contract_locked on public.contracts;
create trigger contract_locked before update on public.contracts for each row execute function public.contract_locked();

alter table public.contract_templates enable row level security;
alter table public.contracts          enable row level security;

drop policy if exists "desk reads templates" on public.contract_templates;
drop policy if exists "managers add templates" on public.contract_templates;
create policy "desk reads templates"   on public.contract_templates for select using (public.is_desk());
create policy "managers add templates" on public.contract_templates for insert with check (public.is_manager());

drop policy if exists "read own contracts or desk" on public.contracts;
drop policy if exists "desk saves contracts" on public.contracts;
create policy "read own contracts or desk" on public.contracts for select
  using (public.is_desk() or exists (select 1 from public.bookings b where b.id = booking_id and b.customer_id = auth.uid()));
create policy "desk saves contracts" on public.contracts for insert with check (public.is_desk());
-- no update or delete rules: nobody can change or remove a contract from the app

-- files: managers add templates, staff add signed contracts, the customer reads their own; nothing is overwritten or deleted
drop policy if exists "contracts: managers add templates" on storage.objects;
drop policy if exists "contracts: desk adds booking files" on storage.objects;
drop policy if exists "contracts: desk or own reads" on storage.objects;
create policy "contracts: managers add templates" on storage.objects for insert
  with check (bucket_id = 'contracts' and (storage.foldername(name))[1] = 'templates' and public.is_manager());
create policy "contracts: desk adds booking files" on storage.objects for insert
  with check (bucket_id = 'contracts' and (storage.foldername(name))[1] ~ '^[0-9]+$' and public.is_desk());
create policy "contracts: desk or own reads" on storage.objects for select
  using (bucket_id = 'contracts' and (public.is_desk() or exists (
    select 1 from public.contracts c join public.bookings b on b.id = c.booking_id
     where c.pdf_path = storage.objects.name and b.customer_id = auth.uid())));

-- ───────────── PERMISSIONS ─────────────
revoke execute on function public.documents_guard(), public.contract_template_number(), public.contract_stamp(), public.contract_locked()
  from public, anon, authenticated;
revoke execute on function public.review_documents(uuid, boolean, text, text[]), public.desk_save_document(text, text, uuid, bigint),
  public.set_active_contract(bigint), public.is_desk() from public, anon;
grant execute on function public.review_documents(uuid, boolean, text, text[]), public.desk_save_document(text, text, uuid, bigint),
  public.set_active_contract(bigint), public.is_desk() to authenticated;


-- ════════════════════════════════════════════════════════════════════════════════════════════════════
-- PART 11 of 13: schema-11.sql
-- ════════════════════════════════════════════════════════════════════════════════════════════════════

-- SRM CARS – database part 11. Run AFTER schema-10.sql (Supabase → SQL Editor → New query → Run). Safe to run more than once.
--
--  1. Customers can remove a wrong ID or licence photo. Only photos the office has not approved (pending or rejected):
--     an approved photo can still be replaced with a new one, but not removed, so a checked customer can't quietly lose their check.
--  2. Rejected photos send the customer a short message (in the app and on the phone): notices kind 'docs_rejected'.

-- ───────────── 1. REMOVE A WRONG PHOTO ─────────────

-- the row
drop policy if exists "remove own unchecked documents" on public.documents;
create policy "remove own unchecked documents" on public.documents for delete
  using (customer_id = auth.uid() and status <> 'verified');
grant delete on public.documents to authenticated;

-- the file, in the customer's own folder, and not one behind an approved photo
drop policy if exists "remove own unchecked document files" on storage.objects;
create policy "remove own unchecked document files" on storage.objects for delete
  using (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text
    and not exists (select 1 from public.documents d where d.path = storage.objects.name and d.status = 'verified'));

-- ───────────── 2. "PHOTOS NOT ACCEPTED" MESSAGE ─────────────
alter table public.notices drop constraint if exists notices_kind_check;
alter table public.notices add constraint notices_kind_check check (kind in ('return_reminder', 'message', 'docs_rejected'));


-- ════════════════════════════════════════════════════════════════════════════════════════════════════
-- PART 12 of 13: schema-12.sql
-- ════════════════════════════════════════════════════════════════════════════════════════════════════

-- SRM CARS – database part 12: security. Run AFTER schema-11.sql, and AFTER the app update that comes with it is published
-- (Supabase → SQL Editor → New query → Run). Safe to run more than once.
--
--  1. ID and licence photos are seen only by the desk (staff, managers, owner), not by drivers.
--  2. An approved photo can't be swapped behind the office's back: customers can no longer overwrite a file
--     (the app gives every new photo a new name), and a photo row can only point to a file in the customer's own folder.
--  3. A customer cancelling a booking can't move it into someone else's account.
--  4. Size and type limits on the three storage buckets.
--  5. contract_locked gets a fixed search_path (Supabase security advisor warning).

-- ───────────── 1. ID AND LICENCE PHOTOS: THE DESK ONLY ─────────────
drop policy if exists "read own or staff" on public.documents;
drop policy if exists "read own or desk" on public.documents;
create policy "read own or desk" on public.documents for select using (customer_id = auth.uid() or public.is_desk());

drop policy if exists "replace own" on public.documents;
drop policy if exists "replace own or desk" on public.documents;
create policy "replace own or desk" on public.documents for update using (customer_id = auth.uid() or public.is_desk());

drop policy if exists "read own documents or staff" on storage.objects;
drop policy if exists "read own documents or desk" on storage.objects;
create policy "read own documents or desk" on storage.objects for select
  using (bucket_id = 'documents' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_desk()));

-- ───────────── 2. NO SWAPPING AN APPROVED PHOTO ─────────────
-- files are only added (new name each time) or removed (schema-11: only when not approved), never overwritten
drop policy if exists "replace own documents" on storage.objects;

create or replace function public.documents_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_desk() then
    new.status := 'pending'; new.reject_reason := null; new.verified_by := null; new.verified_at := null;
    new.booking_id := null; new.uploaded_at := now();
    if tg_op = 'UPDATE' then new.customer_id := old.customer_id; new.kind := old.kind; end if;
    -- a customer's photo must be a file in their own folder (not someone else's)
    if auth.uid() is not null and split_part(coalesce(new.path, ''), '/', 1) <> auth.uid()::text then
      raise exception 'The photo must be in your own folder.';
    end if;
  end if;
  new.verified := (new.status = 'verified');  -- the old column stays in step for older screens
  return new;
end $$;
revoke execute on function public.documents_guard() from public, anon, authenticated;

-- ───────────── 3. CANCEL ONLY YOUR OWN, AND IT STAYS YOURS ─────────────
drop policy if exists "customer cancels own" on public.bookings;
create policy "customer cancels own" on public.bookings for update
  using (customer_id = auth.uid() and status = 'pending')
  with check (customer_id = auth.uid() and status = 'cancelled');

-- ───────────── 4. FILE SIZE AND TYPE LIMITS ─────────────
update storage.buckets set file_size_limit = 5242880,  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'] where id = 'documents';  -- 5 MB photos (the app sends ~300 KB)
update storage.buckets set file_size_limit = 26214400, allowed_mime_types = array['application/pdf'] where id = 'contracts';                         -- 25 MB PDFs
update storage.buckets set file_size_limit = 26214400, allowed_mime_types = array['image/*'] where id = 'car-photos';                                -- 25 MB pictures

-- ───────────── 5. ADVISOR: FIXED SEARCH PATH ─────────────
alter function public.contract_locked() set search_path = '';


-- ════════════════════════════════════════════════════════════════════════════════════════════════════
-- PART 13 of 13: schema-13.sql
-- ════════════════════════════════════════════════════════════════════════════════════════════════════

-- SRM CARS – database part 13: the Contracts page (every customer contract in one place) and Word contract templates.
-- Run AFTER schema-12.sql, straight after the app update that comes with it is published
-- (Supabase → SQL Editor → New query → Run). Safe to run more than once.
--
--  1. contracts: one row per contract, numbered SRM-2026-0001 (numbering starts again each year), with a status:
--     awaiting_signature → signed → closed (car returned), or voided (with a reason).
--     The contract keeps its own copy of the customer, car, plate and dates, so later changes to the rental don't alter it.
--  2. contract_events: the timeline (created, ID & licence verified, signed, returned, closed, voided).
--  3. Rentals make their contract by themselves: an approved app booking or a desk rental → "awaiting signature";
--     a cancelled booking → voided; the car returned → closed. Signing again makes a new contract; the old one is voided.
--  4. Templates: a "What changed?" note, when a version became active, and Word templates (.docx) whose {blanks}
--     the app fills in at hand-over.
--  5. Customer numbers (CUS-0001), a search index, and signed files under signed/<booking id>/ in the contracts bucket.
-- Signed contracts can't be changed or deleted; only the file name can be changed, and voiding needs the manager or owner.

create extension if not exists pg_trgm with schema extensions;

-- ───────────── 1. CUSTOMER NUMBERS (CUS-0001) ─────────────
alter table public.profiles add column if not exists customer_no bigint generated by default as identity;
create unique index if not exists profiles_customer_no on public.profiles (customer_no);

-- ───────────── 2. TEMPLATES ─────────────
alter table public.contract_templates
  add column if not exists note         text,                          -- "What changed?"
  add column if not exists source_path  text,                          -- the Word file (.docx), when the template was made in Word
  add column if not exists fields       text[] not null default '{}',  -- its {blanks}
  add column if not exists activated_at timestamptz;                   -- when it became the active version
update public.contract_templates set activated_at = created_at where active and activated_at is null;

create or replace function public.set_active_contract(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_manager() then raise exception 'Only the manager or the owner can change the contract.'; end if;
  if not exists (select 1 from public.contract_templates where id = p_id) then raise exception 'Contract not found.'; end if;
  update public.contract_templates set active = false where active and id <> p_id;
  update public.contract_templates set active = true, activated_at = now() where id = p_id and not active;
end $$;

-- ───────────── 3. CONTRACTS ─────────────
alter table public.contracts alter column pdf_path drop not null;      -- empty until it is signed
alter table public.contracts alter column signed_at drop not null;
alter table public.contracts alter column signed_at drop default;
alter table public.contracts
  add column if not exists contract_no    text,
  add column if not exists status         text not null default 'awaiting_signature',
  add column if not exists template_id    bigint references public.contract_templates(id) on delete set null,
  add column if not exists customer_id    uuid references public.profiles(id) on delete set null,
  add column if not exists customer_no    text,
  add column if not exists customer_name  text,
  add column if not exists customer_phone text,
  add column if not exists car_id         bigint references public.cars(id) on delete set null,
  add column if not exists car_name       text,
  add column if not exists plate          text,
  add column if not exists pickup_at      timestamptz,
  add column if not exists return_at      timestamptz,
  add column if not exists closed_at      timestamptz,
  add column if not exists voided_at      timestamptz,
  add column if not exists void_reason    text,
  add column if not exists voided_by      uuid references public.profiles(id) on delete set null,
  add column if not exists file_name      text,
  add column if not exists signature_path text,
  add column if not exists fields         jsonb not null default '{}',   -- every {blank} as it was written on the contract
  add column if not exists created_at     timestamptz not null default now();
alter table public.contracts drop constraint if exists contracts_status_check;
alter table public.contracts add constraint contracts_status_check check (status in ('awaiting_signature', 'signed', 'closed', 'voided'));
alter table public.contracts add column if not exists search text generated always as (lower(
  coalesce(contract_no, '') || ' ' || coalesce(customer_name, '') || ' ' || coalesce(customer_no, '') || ' ' ||
  coalesce(customer_phone, '') || ' ' || coalesce(car_name, '') || ' ' || coalesce(plate, ''))) stored;

create unique index if not exists contracts_no on public.contracts (contract_no);
create index if not exists contracts_status on public.contracts (status);
create index if not exists contracts_signed_at on public.contracts (signed_at desc);
create index if not exists contracts_created on public.contracts (created_at desc);
create index if not exists contracts_car on public.contracts (car_id);
create index if not exists contracts_search on public.contracts using gin (search extensions.gin_trgm_ops);

-- contract numbers: SRM-<year>-0001, counted per year (Erbil time)
create table if not exists public.contract_numbers (year int primary key, last int not null default 0);
alter table public.contract_numbers enable row level security;   -- no policies on purpose: only the database uses it

create or replace function public.next_contract_no() returns text
language plpgsql security definer set search_path = public as $$
declare y int := extract(year from now() at time zone 'Asia/Baghdad'); n int;
begin
  insert into public.contract_numbers (year, last) values (y, 1)
  on conflict (year) do update set last = public.contract_numbers.last + 1
  returning last into n;
  return 'SRM-' || y || '-' || lpad(n::text, 4, '0');
end $$;

-- SRM-2026-0148_Hawre-Aziz_Toyota-Land-Cruiser_5Dec.pdf (the same rule as autoFileName in src/lib/contractBlanks.js)
create or replace function public.contract_file_name(p_no text, p_customer text, p_car text, p_pickup timestamptz) returns text
language sql stable set search_path = '' as $$
  select concat_ws('_', p_no,
    nullif(regexp_replace(regexp_replace(trim(coalesce(p_customer, '')), '\s+', '-', 'g'), '[^[:alnum:]-]', '', 'g'), ''),
    nullif(regexp_replace(regexp_replace(regexp_replace(trim(coalesce(p_car, '')), '\s+(19|20)[0-9]{2}$', ''), '\s+', '-', 'g'), '[^[:alnum:]-]', '', 'g'), ''),
    to_char(p_pickup at time zone 'Asia/Baghdad', 'FMDDMon')) || '.pdf'
$$;

-- old rules: signing used to add rows straight from the app, and nothing could change afterwards
drop trigger if exists contract_stamp on public.contracts;
drop trigger if exists contract_locked on public.contracts;
drop function if exists public.contract_stamp();
drop function if exists public.contract_locked();

-- numbers, the copy of the rental, and the lock: what was signed never changes
create or replace function public.contract_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record; tpl public.contract_templates;
begin
  if tg_op = 'INSERT' then
    new.contract_no := coalesce(new.contract_no, public.next_contract_no());
    new.version := coalesce((select max(version) from public.contracts where booking_id = new.booking_id), 0) + 1;
    new.created_at := now();
  else
    if (new.contract_no, new.booking_id, new.version, new.created_at) is distinct from (old.contract_no, old.booking_id, old.version, old.created_at) then
      raise exception 'The contract number and its rental cannot be changed.';
    end if;
    if old.status = 'voided' and new.status <> 'voided' then raise exception 'A voided contract stays voided.'; end if;
    if old.status = 'closed' and new.status not in ('closed', 'voided') then raise exception 'A closed contract cannot be opened again.'; end if;
    if old.status = 'signed' and new.status = 'awaiting_signature' then raise exception 'A signed contract cannot be changed. Sign again to make a new version.'; end if;
    if old.status <> 'awaiting_signature' and (
         new.pdf_path, new.kind, new.template_id, new.template_version, new.signed_at, new.signed_by_staff, new.staff_name, new.fields,
         new.signature_path, new.customer_id, new.customer_no, new.customer_name, new.customer_phone, new.car_id, new.car_name, new.plate,
         new.pickup_at, new.return_at)
       is distinct from (
         old.pdf_path, old.kind, old.template_id, old.template_version, old.signed_at, old.signed_by_staff, old.staff_name, old.fields,
         old.signature_path, old.customer_id, old.customer_no, old.customer_name, old.customer_phone, old.car_id, old.car_name, old.plate,
         old.pickup_at, old.return_at) then
      raise exception 'A signed contract cannot be changed. Sign again to make a new version.';
    end if;
  end if;

  if new.pdf_path is not null and (split_part(new.pdf_path, '/', 1) <> 'signed' or split_part(new.pdf_path, '/', 2) <> new.booking_id::text) then
    raise exception 'The file must be in the booking''s folder.';
  end if;

  -- until it is signed, the contract follows the rental (and the template that is active now)
  if tg_op = 'INSERT' or old.status = 'awaiting_signature' then
    select b.customer_id, b.car_id, b.starts_at, b.ends_at, coalesce(nullif(trim(b.walkin_name), ''), p.full_name, p.email) as name,
           coalesce(nullif(trim(b.walkin_phone), ''), p.phone) as phone, p.customer_no, c.name as car, c.plate
      into r
      from public.bookings b left join public.profiles p on p.id = b.customer_id left join public.cars c on c.id = b.car_id
     where b.id = new.booking_id;
    if not found then raise exception 'Booking not found.'; end if;
    new.customer_id := r.customer_id; new.customer_name := r.name; new.customer_phone := r.phone;
    new.customer_no := case when r.customer_no is not null then 'CUS-' || lpad(r.customer_no::text, 4, '0') end;
    new.car_id := r.car_id; new.car_name := r.car; new.plate := r.plate; new.pickup_at := r.starts_at; new.return_at := r.ends_at;
    if new.status = 'awaiting_signature' then
      select * into tpl from public.contract_templates where active;
      new.template_id := tpl.id; new.template_version := tpl.version;
    end if;
  end if;

  if new.status <> 'awaiting_signature' and new.file_name is null then
    new.file_name := public.contract_file_name(new.contract_no, new.customer_name, new.car_name, new.pickup_at);
  end if;
  return new;
end $$;
drop trigger if exists contract_guard on public.contracts;
create trigger contract_guard before insert or update on public.contracts for each row execute function public.contract_guard();

-- ───────────── 4. TIMELINE ─────────────
create table if not exists public.contract_events (
  id          bigint generated always as identity primary key,
  contract_id bigint not null references public.contracts(id) on delete cascade,
  type        text not null check (type in ('created', 'id_verified', 'signed', 'returned', 'closed', 'voided')),
  by_staff    uuid references public.profiles(id) on delete set null,
  staff_name  text,
  note        text,
  created_at  timestamptz not null default now()
);
create index if not exists contract_events_contract on public.contract_events (contract_id, created_at);
alter table public.contract_events enable row level security;
drop policy if exists "desk reads contract events" on public.contract_events;
create policy "desk reads contract events" on public.contract_events for select using (public.is_desk());
-- no insert, update or delete rules: only the database writes the timeline

create or replace function public.contract_log() returns trigger
language plpgsql security definer set search_path = public as $$
declare who uuid := auth.uid(); nm text; d record;
begin
  select coalesce(nullif(full_name, ''), email) into nm from public.profiles where id = who;
  if tg_op = 'INSERT' then
    insert into public.contract_events (contract_id, type, by_staff, staff_name, note)
    values (new.id, 'created', who, nm, case when new.template_version is not null then 'v' || new.template_version end);
  end if;
  if new.signed_at is not null and (tg_op = 'INSERT' or old.signed_at is null) then
    -- ID and licence: when the office approved them (the customer's photos, or the ones taken at the desk for this rental)
    select x.verified_at, x.verified_by, coalesce(nullif(p.full_name, ''), p.email) as name into d
      from public.documents x left join public.profiles p on p.id = x.verified_by
     where x.status = 'verified' and ((new.customer_id is not null and x.customer_id = new.customer_id) or x.booking_id = new.booking_id)
     order by x.verified_at desc nulls last limit 1;
    if found then
      insert into public.contract_events (contract_id, type, by_staff, staff_name, created_at)
      values (new.id, 'id_verified', d.verified_by, d.name, coalesce(least(d.verified_at, new.signed_at), new.signed_at));
    end if;
    insert into public.contract_events (contract_id, type, by_staff, staff_name, note, created_at)
    values (new.id, 'signed', who, nm, case when new.kind = 'scan' then 'scan' end, new.signed_at);
  end if;
  if new.status = 'closed' and (tg_op = 'INSERT' or old.status <> 'closed') then
    insert into public.contract_events (contract_id, type, by_staff, staff_name, created_at)
    values (new.id, 'returned', who, nm, coalesce(new.closed_at, now())), (new.id, 'closed', who, nm, coalesce(new.closed_at, now()));
  end if;
  if new.status = 'voided' and (tg_op = 'INSERT' or old.status <> 'voided') then
    insert into public.contract_events (contract_id, type, by_staff, staff_name, note, created_at)
    values (new.id, 'voided', coalesce(new.voided_by, who), (select coalesce(nullif(full_name, ''), email) from public.profiles where id = coalesce(new.voided_by, who)),
            new.void_reason, coalesce(new.voided_at, now()));
  end if;
  return null;
end $$;
drop trigger if exists contract_log on public.contracts;
create trigger contract_log after insert or update on public.contracts for each row execute function public.contract_log();

-- ───────────── 5. RENTALS MAKE THEIR CONTRACT ─────────────
create or replace function public.booking_contract_sync() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status in ('confirmed', 'active') and new.status is distinct from old.status
     and not exists (select 1 from public.contracts where booking_id = new.id and status <> 'voided') then
    insert into public.contracts (booking_id) values (new.id);
  end if;
  if new.status = 'cancelled' and old.status <> 'cancelled' then
    update public.contracts set status = 'voided', voided_at = now(), voided_by = auth.uid(), void_reason = 'Booking cancelled'
     where booking_id = new.id and status = 'awaiting_signature';
  end if;
  if new.status = 'completed' and old.status <> 'completed' then
    update public.contracts set status = 'closed', closed_at = coalesce(new.returned_at, now()) where booking_id = new.id and status = 'signed';
    update public.contracts set status = 'voided', voided_at = now(), voided_by = auth.uid(), void_reason = 'Car returned before the contract was signed'
     where booking_id = new.id and status = 'awaiting_signature';
  end if;
  -- new dates or another car: a contract that is not signed yet follows (contract_guard copies them)
  if (new.starts_at, new.ends_at, new.car_id, new.walkin_name, new.walkin_phone) is distinct from (old.starts_at, old.ends_at, old.car_id, old.walkin_name, old.walkin_phone) then
    update public.contracts set status = status where booking_id = new.id and status = 'awaiting_signature';
  end if;
  return null;
end $$;
drop trigger if exists booking_contract_sync on public.bookings;
create trigger booking_contract_sync after update on public.bookings for each row execute function public.booking_contract_sync();

-- rentals that are already approved or out get their contract now
insert into public.contracts (booking_id)
select b.id from public.bookings b
 where b.status in ('confirmed', 'active') and not exists (select 1 from public.contracts c where c.booking_id = b.id and c.status <> 'voided');

-- ───────────── 6. WHAT THE STAFF PAGE CALLS ─────────────
-- The contract to sign for a rental: the one waiting for a signature, or a new one (signing again)
create or replace function public.contract_prepare(p_booking bigint) returns public.contracts
language plpgsql security definer set search_path = public as $$
declare c public.contracts;
begin
  if not public.is_desk() then raise exception 'Only staff can sign contracts.'; end if;
  if not exists (select 1 from public.bookings where id = p_booking) then raise exception 'Booking not found.'; end if;
  select * into c from public.contracts where booking_id = p_booking and status = 'awaiting_signature' order by id desc limit 1 for update;
  if found then
    update public.contracts set status = status where id = c.id returning * into c;   -- copy the rental again
  else
    insert into public.contracts (booking_id) values (p_booking) returning * into c;
  end if;
  return c;
end $$;

-- Signed (on the iPad) or a scanned paper contract: the file is saved first, then this locks the contract.
-- The rental's earlier contract is voided: "Replaced by SRM-…".
create or replace function public.contract_sign(p_id bigint, p_path text, p_kind text default 'signed', p_template bigint default null,
                                                p_fields jsonb default '{}', p_signature text default null)
returns public.contracts
language plpgsql security definer set search_path = public as $$
declare c public.contracts; t public.contract_templates; done boolean;
begin
  if not public.is_desk() then raise exception 'Only staff can sign contracts.'; end if;
  select * into c from public.contracts where id = p_id for update;
  if not found then raise exception 'Contract not found.'; end if;
  if c.status <> 'awaiting_signature' then raise exception 'This contract is already signed or voided. Open the rental to sign again.'; end if;
  if coalesce(p_kind, '') not in ('signed', 'scan') then raise exception 'Unknown kind of contract.'; end if;
  if split_part(coalesce(p_path, ''), '/', 1) <> 'signed' or split_part(p_path, '/', 2) <> c.booking_id::text then
    raise exception 'The file must be in the booking''s folder.';
  end if;
  if not exists (select 1 from storage.objects where bucket_id = 'contracts' and name = p_path) then
    raise exception 'The contract file was not saved. Try again.';
  end if;
  if p_signature is not null and (split_part(p_signature, '/', 1) <> 'signed' or split_part(p_signature, '/', 2) <> c.booking_id::text) then
    raise exception 'The file must be in the booking''s folder.';
  end if;
  if p_template is not null then select * into t from public.contract_templates where id = p_template; end if;
  select status = 'completed' into done from public.bookings where id = c.booking_id;

  update public.contracts
     set status = case when done then 'closed' else 'signed' end, closed_at = case when done then now() end,
         kind = p_kind, pdf_path = p_path, signature_path = p_signature, fields = coalesce(p_fields, '{}'),
         template_id = t.id, template_version = t.version, signed_at = now(), signed_by_staff = auth.uid(),
         staff_name = (select coalesce(nullif(full_name, ''), email) from public.profiles where id = auth.uid())
   where id = p_id returning * into c;

  update public.contracts set status = 'voided', voided_at = now(), voided_by = auth.uid(), void_reason = 'Replaced by ' || c.contract_no
   where booking_id = c.booking_id and id <> c.id and status in ('signed', 'closed');
  return c;
end $$;

-- Void: the manager or the owner, with a reason. The contract stays in the archive.
create or replace function public.contract_void(p_id bigint, p_reason text) returns public.contracts
language plpgsql security definer set search_path = public as $$
declare c public.contracts;
begin
  if not public.is_manager() then raise exception 'Only the manager or the owner can void a contract.'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'Write why the contract is voided.'; end if;
  update public.contracts set status = 'voided', voided_at = now(), voided_by = auth.uid(), void_reason = left(trim(p_reason), 500)
   where id = p_id and status <> 'voided' returning * into c;
  if not found then raise exception 'This contract is already voided.'; end if;
  return c;
end $$;

-- The PDF's file name: letters, digits, - _ . and it ends in .pdf. A closed or voided contract: the manager or the owner.
create or replace function public.contract_rename(p_id bigint, p_name text) returns public.contracts
language plpgsql security definer set search_path = public as $$
declare c public.contracts; v text;
begin
  if not public.is_desk() then raise exception 'Only staff can rename contracts.'; end if;
  v := regexp_replace(regexp_replace(trim(coalesce(p_name, '')), '\s+', '-', 'g'), '[^[:alnum:]_.-]', '', 'g');
  v := regexp_replace(v, '(\.pdf)+$', '', 'i');
  if v = '' then raise exception 'Type a file name.'; end if;
  v := left(v, 116) || '.pdf';
  select * into c from public.contracts where id = p_id for update;
  if not found then raise exception 'Contract not found.'; end if;
  if c.status in ('closed', 'voided') and not public.is_manager() then
    raise exception 'Only the manager or the owner can rename a closed contract.';
  end if;
  update public.contracts set file_name = v where id = p_id returning * into c;
  return c;
end $$;

-- Counts for the filter chips (same filters as the list)
create or replace function public.contract_counts(p_q text default null, p_from timestamptz default null, p_to timestamptz default null, p_car bigint default null)
returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object(
    'all', count(*),
    'awaiting_signature', count(*) filter (where status = 'awaiting_signature'),
    'signed', count(*) filter (where status = 'signed'),
    'closed', count(*) filter (where status = 'closed'),
    'voided', count(*) filter (where status = 'voided'))
  from public.contracts
  where (coalesce(trim(p_q), '') = '' or search like '%' || replace(replace(replace(lower(trim(p_q)), '\', '\\'), '%', '\%'), '_', '\_') || '%')
    and (p_from is null or created_at >= p_from) and (p_to is null or created_at < p_to)
    and (p_car is null or car_id = p_car)
$$;

-- The four cards at the top
create or replace function public.contract_stats() returns jsonb
language sql stable set search_path = public as $$
  with k as (select date_trunc('month', now() at time zone 'Asia/Baghdad') at time zone 'Asia/Baghdad' as month,
                    date_trunc('day', now() at time zone 'Asia/Baghdad') at time zone 'Asia/Baghdad' as today)
  select jsonb_build_object(
    'signed_month', count(*) filter (where signed_at >= k.month and status <> 'voided'),
    'awaiting', count(*) filter (where status = 'awaiting_signature'),
    'awaiting_today', count(*) filter (where status = 'awaiting_signature' and pickup_at >= k.today and pickup_at < k.today + interval '1 day'),
    'out', count(*) filter (where status = 'signed'),
    'due_week', count(*) filter (where status = 'signed' and return_at < now() + interval '7 days'))
  from public.contracts, k
$$;

-- How many contracts were signed with each template version
create or replace function public.contract_template_usage() returns table (template_version int, signed bigint)
language sql stable set search_path = public as $$
  select template_version, count(*) from public.contracts where signed_at is not null and template_version is not null group by 1
$$;

-- ───────────── 7. WHO SEES WHAT ─────────────
-- the desk (staff, managers, owner) reads every contract; a customer reads their own once it is signed.
-- Contracts are made only by the functions above: no insert, update or delete rules for the app.
drop policy if exists "read own contracts or desk" on public.contracts;
create policy "read own contracts or desk" on public.contracts for select
  using (public.is_desk() or (pdf_path is not null and exists (select 1 from public.bookings b where b.id = booking_id and b.customer_id = auth.uid())));
drop policy if exists "desk saves contracts" on public.contracts;

-- files: signed contracts and signatures under signed/<booking id>/; Word templates (.docx) next to the PDFs
drop policy if exists "contracts: desk adds booking files" on storage.objects;
drop policy if exists "contracts: desk adds signed files" on storage.objects;
create policy "contracts: desk adds signed files" on storage.objects for insert
  with check (bucket_id = 'contracts' and (storage.foldername(name))[1] = 'signed' and (storage.foldername(name))[2] ~ '^[0-9]+$' and public.is_desk());
update storage.buckets set allowed_mime_types = array['application/pdf', 'image/png',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'] where id = 'contracts';

revoke execute on function public.contract_guard(), public.contract_log(), public.booking_contract_sync(), public.next_contract_no()
  from public, anon, authenticated;
revoke execute on function public.contract_prepare(bigint), public.contract_sign(bigint, text, text, bigint, jsonb, text),
  public.contract_void(bigint, text), public.contract_rename(bigint, text), public.contract_counts(text, timestamptz, timestamptz, bigint),
  public.contract_stats(), public.contract_template_usage(), public.contract_file_name(text, text, text, timestamptz) from public, anon;
grant execute on function public.contract_prepare(bigint), public.contract_sign(bigint, text, text, bigint, jsonb, text),
  public.contract_void(bigint, text), public.contract_rename(bigint, text), public.contract_counts(text, timestamptz, timestamptz, bigint),
  public.contract_stats(), public.contract_template_usage(), public.contract_file_name(text, text, text, timestamptz) to authenticated;
