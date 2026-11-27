-- SRM CARS – database part 3. Run after schema.sql and schema-2.sql (SQL Editor → New query → Run).
-- 360° view photos (in order, walking around the car) and extra specs for the car page
alter table public.cars add column if not exists spin  text[] not null default '{}';
alter table public.cars add column if not exists specs jsonb  not null default '{}';

-- Business, Road trip and Birthday are no longer offered
update public.cars set occasions = array_remove(array_remove(array_remove(occasions, 'Business'), 'Road trip'), 'Birthday');

-- Specs for the sample fleet (edit any time in Admin → Cars)
update public.cars c set specs = v.specs from (values
  ('12-A 4401', '{"power":203,"topSpeed":210,"engine":"2.5L 4-cylinder"}'::jsonb),
  ('12-A 7720', '{"power":169,"topSpeed":180,"engine":"2.0L 4-cylinder"}'),
  ('12-B 1180', '{"power":187,"topSpeed":200,"engine":"2.5L 4-cylinder"}'),
  ('12-B 3307', '{"power":187,"topSpeed":200,"engine":"2.5L 4-cylinder"}'),
  ('12-C 0909', '{"power":255,"topSpeed":250,"engine":"2.0L turbo"}'),
  ('12-C 5151', '{"power":409,"topSpeed":210,"engine":"3.5L twin-turbo V6"}'),
  ('12-C 1010', '{"power":429,"topSpeed":250,"engine":"3.0L turbo inline-6"}'),
  ('12-C 6363', '{"power":577,"topSpeed":220,"engine":"4.0L twin-turbo V8"}'),
  ('12-D 6000', '{"power":409,"topSpeed":210,"engine":"3.5L twin-turbo V6"}'),
  ('12-D 3500', '{"power":302,"topSpeed":210,"engine":"3.5L V6"}'),
  ('12-E 1001', '{"power":395,"topSpeed":242,"engine":"3.0L turbo inline-6"}'),
  ('12-E 2002', '{"power":395,"topSpeed":242,"engine":"3.0L turbo inline-6"}'),
  ('12-F 5005', '{"power":375,"topSpeed":250,"engine":"3.0L turbo inline-6"}'),
  ('12-F 5050', '{"power":248,"topSpeed":250,"engine":"2.0L turbo"}'),
  ('12-G 6200', '{"power":400,"topSpeed":210,"engine":"5.6L V8"}')
) as v(plate, specs) where c.plate = v.plate;
