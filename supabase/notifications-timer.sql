-- SRM CARS: the notifications timer waits up to 30 seconds for the "push" function (it gave up after 5 and could cut a reminder off).
-- Run once in the Supabase SQL Editor. Safe to run again: it replaces the timer with the same name.
select cron.schedule('srm-return-reminders', '*/30 * * * *', $job$
  select net.http_post(
    url     := 'https://ilpcfvgsfafkrdcqlfhn.supabase.co/functions/v1/push',
    headers := '{"Content-Type": "application/json"}'::jsonb,
    body    := '{"type": "tick"}'::jsonb,
    timeout_milliseconds := 30000
  )
$job$);
