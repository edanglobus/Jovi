-- B43 spike only. Never copy to the repo's supabase/migrations: it keeps codes in plain text. Throwaway hooks for the local proof, not production code.
create table public.spike_sms_sends (
  id bigserial primary key,
  phone text not null,
  otp text not null,
  at timestamptz not null default now()
);

-- Send SMS hook: sees every send (and the code). Here it only records it.
create function public.send_sms_hook(event jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.spike_sms_sends (phone, otp)
  values (event->'user'->>'phone', event->'sms'->>'otp');
  return '{}'::jsonb;
end $$;

-- Access token hook: adds a claim so the proof can see whether the hook ran.
create function public.custom_access_token_hook(event jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare claims jsonb := event->'claims';
begin
  claims := jsonb_set(claims, '{spike_hook}', 'true'::jsonb);
  return jsonb_build_object('claims', claims);
end $$;

grant usage on schema public to supabase_auth_admin;
grant execute on function public.send_sms_hook to supabase_auth_admin;
grant execute on function public.custom_access_token_hook to supabase_auth_admin;
grant insert on public.spike_sms_sends to supabase_auth_admin;
grant usage on sequence public.spike_sms_sends_id_seq to supabase_auth_admin;
revoke execute on function public.send_sms_hook from public, anon, authenticated;
revoke execute on function public.custom_access_token_hook from public, anon, authenticated;
