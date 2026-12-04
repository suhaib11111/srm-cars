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
