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
