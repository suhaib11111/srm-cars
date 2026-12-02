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
