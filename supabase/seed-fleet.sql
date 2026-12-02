-- SRM CARS sample fleet (photos are in public/cars, credits in src/lib/photoCredits.json).
-- Run once in Supabase → SQL Editor if your cars table is empty. Replace with your real cars any time in Admin → Cars.
insert into public.cars (name, plate, type, gearbox, seats, fuel, price_per_day, occasions, photos) values
  ('Toyota Camry 2024', '12-A 4401', 'Sedan', 'Automatic', 5, 'Petrol', 45, array['Self-drive','Airport','Business','Birthday']::text[], array['/cars/toyota-camry.webp']::text[]),
  ('Toyota Corolla 2025', '12-A 7720', 'Sedan', 'Automatic', 5, 'Hybrid', 35, array['Self-drive','Airport','Business']::text[], array['/cars/toyota-corolla.webp']::text[]),
  ('Hyundai Tucson 2023', '12-B 1180', 'SUV', 'Automatic', 5, 'Petrol', 60, array['Road trip','Airport','Self-drive']::text[], array['/cars/hyundai-tucson.webp']::text[]),
  ('Kia Sportage 2023', '12-B 3307', 'SUV', 'Automatic', 5, 'Petrol', 55, array['Road trip','Self-drive']::text[], array['/cars/kia-sportage.webp']::text[]),
  ('Mercedes-Benz E-Class 2022', '12-C 0909', 'Luxury', 'Automatic', 5, 'Petrol', 95, array['Wedding','Business','Birthday','With driver']::text[], array['/cars/mercedes-e-class.webp']::text[]),
  ('Toyota Land Cruiser 2022', '12-C 5151', 'Luxury', 'Automatic', 7, 'Petrol', 120, array['Wedding','With driver','Road trip']::text[], array['/cars/toyota-land-cruiser.webp']::text[]),
  ('Mercedes-Benz S-Class 2023', '12-C 1010', 'Luxury', 'Automatic', 5, 'Petrol', 180, array['Wedding','With driver','Business']::text[], array['/cars/mercedes-s-class.webp']::text[]),
  ('Mercedes-Benz G-Class 2022', '12-C 6363', 'Luxury', 'Automatic', 5, 'Petrol', 250, array['Wedding','Birthday','Road trip']::text[], array['/cars/mercedes-g-class.webp']::text[]),
  ('Lexus LX 600 2023', '12-D 6000', 'Luxury', 'Automatic', 7, 'Petrol', 200, array['Wedding','With driver','Road trip','Business']::text[], array['/cars/lexus-lx.webp']::text[]),
  ('Lexus ES 350 2022', '12-D 3500', 'Sedan', 'Automatic', 5, 'Petrol', 85, array['Business','Airport','Self-drive','Wedding']::text[], array['/cars/lexus-es.webp']::text[]),
  ('Range Rover Vogue 2023', '12-E 1001', 'Luxury', 'Automatic', 5, 'Petrol', 220, array['Wedding','With driver','Business']::text[], array['/cars/range-rover.webp']::text[]),
  ('Range Rover Sport 2023', '12-E 2002', 'Luxury', 'Automatic', 5, 'Petrol', 170, array['Wedding','Road trip','Birthday']::text[], array['/cars/range-rover-sport.webp']::text[]),
  ('BMW X5 2023', '12-F 5005', 'SUV', 'Automatic', 5, 'Petrol', 150, array['Business','Road trip','Self-drive']::text[], array['/cars/bmw-x5.webp']::text[]),
  ('BMW 5 Series 2023', '12-F 5050', 'Sedan', 'Automatic', 5, 'Petrol', 110, array['Business','Self-drive','Airport']::text[], array['/cars/bmw-5-series.webp']::text[]),
  ('Nissan Patrol 2022', '12-G 6200', 'SUV', 'Automatic', 7, 'Petrol', 130, array['Road trip','With driver','Airport']::text[], array['/cars/nissan-patrol.webp']::text[])
on conflict (plate) do nothing;
