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
