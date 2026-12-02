-- SRM CARS: adds the Hyundai Elantra 2020 ($500 a month), Hyundai Elantra 2024 ($550), Hyundai Elantra 2025 ($550) and Nissan Sunny ($400). All petrol.
-- Run once in the Supabase SQL Editor. Safe to run again.
insert into public.cars (name, type, gearbox, seats, fuel, price_per_day, occasions, photos, specs)
select v.* from (values
  ('Hyundai Elantra 2020', 'Sedan', 'Automatic', 5, 'Petrol', 35, array['Self-drive']::text[], array['/cars/hyundai-elantra-2020.webp']::text[],
   '{"power": 147, "engine": "2.0L petrol", "monthIn": 500, "monthOut": 500}'::jsonb),
  ('Hyundai Elantra 2025', 'Sedan', 'Automatic', 5, 'Petrol', 35, array['Self-drive']::text[], array['/cars/hyundai-elantra-2025.webp']::text[],
   '{"power": 147, "engine": "2.0L petrol", "monthIn": 550, "monthOut": 550}'::jsonb),
  ('Hyundai Elantra 2024', 'Sedan', 'Automatic', 5, 'Petrol', 35, array['Self-drive']::text[], array['/cars/hyundai-elantra-2024.webp']::text[],
   '{"power": 147, "engine": "2.0L petrol", "monthIn": 550, "monthOut": 550}'::jsonb),
  ('Nissan Sunny 2023', 'Sedan', 'Automatic', 5, 'Petrol', 35, array['Self-drive']::text[], array['/cars/nissan-sunny.webp']::text[],
   '{"power": 109, "engine": "1.6L petrol", "monthIn": 400, "monthOut": 400}'::jsonb)
) as v(name, type, gearbox, seats, fuel, price_per_day, occasions, photos, specs)
where not exists (select 1 from public.cars c where c.name = v.name);
