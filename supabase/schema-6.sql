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
