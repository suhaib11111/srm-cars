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
