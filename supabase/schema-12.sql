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
