-- SRM CARS: adds the Toyota Corolla 2021 and the Nissan Patrol 2025 (both petrol, monthly prices).
-- Run once in the Supabase SQL Editor (safe to run again: it never adds the same car twice).
-- Patrol price ($3000 in the city, $3500 outside) is a suggestion from Dubai rental prices: change it here or later in the car form.
insert into public.cars (name, type, gearbox, seats, fuel, price_per_day, occasions, photos, specs)
select v.* from (values
  ('Toyota Corolla 2021', 'Sedan', 'Automatic', 5, 'Petrol', 35, array['Self-drive','Airport']::text[], array['/cars/toyota-corolla-2021.webp']::text[],
   '{"power": 139, "engine": "1.8L petrol", "monthIn": 550, "monthOut": 650}'::jsonb),
  ('Nissan Patrol 2025', 'SUV', 'Automatic', 8, 'Petrol', 130, array['Self-drive','With driver','Airport']::text[], array['/cars/nissan-patrol-2025.webp']::text[],
   '{"power": 425, "engine": "3.5L V6 turbo", "monthIn": 3000, "monthOut": 3500}'::jsonb)
) as v(name, type, gearbox, seats, fuel, price_per_day, occasions, photos, specs)
where not exists (select 1 from public.cars c where c.name = v.name);
