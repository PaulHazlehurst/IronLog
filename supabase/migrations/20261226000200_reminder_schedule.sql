-- Looks for due reminders every five minutes, and wakes the reminders
-- function only when there is one to send.
create extension if not exists pg_cron;
create extension if not exists pg_net;

update private.config set function_url = 'https://tijgpckhqtyrzcxwxpqr.supabase.co/functions/v1/reminders';

create function private.send_due_reminders() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from private.due_reminders()) then
    perform net.http_post(
      url := (select function_url from private.config),
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', (select cron_secret from private.config)),
      body := '{}'::jsonb,
      timeout_milliseconds := 20000);
  end if;
end $$;
revoke all on function private.send_due_reminders() from public, anon, authenticated;

select cron.schedule('iron-log-reminders', '*/5 * * * *', 'select private.send_due_reminders()');
select cron.schedule('iron-log-tidy', '17 4 * * *', $$
  delete from private.record_history where replaced_at < now() - interval '90 days';
  delete from cron.job_run_details where end_time < now() - interval '7 days';
$$);
