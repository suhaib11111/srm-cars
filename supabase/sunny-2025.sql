-- SRM CARS: the first Nissan Sunny becomes the 2023, and the Nissan Sunny 2025 is added ($450 a month).
-- Run once in the Supabase SQL Editor, after the site is published. Safe to run again.
update public.cars set name = 'Nissan Sunny 2023' where name = 'Nissan Sunny';

insert into public.cars (name, type, gearbox, seats, fuel, price_per_day, occasions, photos, specs)
select 'Nissan Sunny 2025', 'Sedan', 'Automatic', 5, 'Petrol', 35, array['Self-drive']::text[], array['/cars/nissan-sunny-2025.webp']::text[],
       '{"power": 118, "engine": "1.6L petrol", "monthIn": 450, "monthOut": 450}'::jsonb
where not exists (select 1 from public.cars c where c.name = 'Nissan Sunny 2025');
