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
