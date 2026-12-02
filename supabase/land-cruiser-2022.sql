-- SRM CARS: Toyota Land Cruiser is the 2022 model, $2200 a month (same inside and outside the city).
-- Run once in the Supabase SQL Editor (safe to run again).
update public.cars
set name = 'Toyota Land Cruiser 2022',
    specs = coalesce(specs, '{}'::jsonb) || '{"monthIn": 2200, "monthOut": 2200}'::jsonb
where name in ('Toyota Land Cruiser 2023', 'Toyota Land Cruiser 2022');
