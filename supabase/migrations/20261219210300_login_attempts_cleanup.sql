-- Hourly cleanup of the password login lockout rows (B37). The lockout reads 15 minutes back,
-- so a row older than 1 hour is never read again.
-- Spec: agent-os/specs/2026-12-15-0510-login-without-sms (shape.md "B37 build")

-- Deletes lockout rows older than 1 hour; answers how many. Not security definer: the cron job
-- runs it as the owner. Granted to no one.
create function identity.delete_old_login_attempts() returns integer
language sql set search_path = '' as $$
  with gone as (
    delete from identity.login_attempts a where a.at < now() - interval '1 hour' returning 1)
  select count(*)::integer from gone
$$;

revoke execute on function identity.delete_old_login_attempts()
  from public, anon, authenticated, service_role, jovi_api;

-- Hourly at 41 minutes past (away from the other sweeps). cron.schedule replaces a job of the
-- same name.
select cron.schedule(
  'delete-old-login-attempts', '41 * * * *', 'select identity.delete_old_login_attempts()');
