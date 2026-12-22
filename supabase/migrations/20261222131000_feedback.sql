-- B327: help and feedback. Any member sends feedback from the help screen; the API saves it here
-- and the FeedbackSent listener emails it to Jovi support after the commit (outbox, B76).
-- Spec: agent-os/specs/2026-12-22-0500-feedback

create schema support;
grant usage on schema support to authenticated, service_role, jovi_api;
alter default privileges in schema support revoke execute on functions from public;

-- The lengths repeat feedbackLimits in @jovi/shared, so a write that skipped the API still fits.
create table support.feedback (
  id uuid primary key default platform.uuid_v7(),
  business_id uuid not null references identity.businesses (id) on delete restrict,
  -- The sender. Kept after they leave: support finds them by id.
  user_id uuid not null references identity.users (id) on delete restrict,
  text text not null check (char_length(text) between 1 and 2000),
  screen text not null check (char_length(screen) between 1 and 100),
  app_version text not null check (char_length(app_version) between 1 and 40),
  device text not null check (char_length(device) between 1 and 120),
  created_at timestamptz not null default now()
);
create index feedback_business_created on support.feedback (business_id, created_at);
create index feedback_user on support.feedback (user_id);

create trigger audit after insert or update or delete on support.feedback
  for each row execute function audit.capture_change();
insert into audit.columns (table_name, column_name, personal) values
  ('support.feedback', 'id', false),
  ('support.feedback', 'business_id', false),
  ('support.feedback', 'user_id', false),
  ('support.feedback', 'text', true),
  ('support.feedback', 'screen', false),
  ('support.feedback', 'app_version', false),
  ('support.feedback', 'device', true),
  ('support.feedback', 'created_at', false);

-- The sender's own rows in a business they are in now. No write policy: only send_feedback.
alter table support.feedback enable row level security;
revoke all on support.feedback from public, anon, authenticated, service_role, jovi_api;
grant select on support.feedback to authenticated;
grant select on support.feedback to service_role;
create policy feedback_read on support.feedback for select to authenticated
  using (user_id = (select auth.uid())
         and business_id = any ((select platform.my_business_ids())::uuid[]));

-- Door of identity: the person's name while their membership here is not removed, else null.
-- Granted to no one: only support.feedback_email calls it.
create function identity.live_member_name(business uuid, person uuid) returns text
language sql stable security definer set search_path = '' as $$
  select identity.member_name(live_member_name.business, live_member_name.person)
   where exists (select 1 from identity.memberships m
                  where m.business_id = live_member_name.business
                    and m.user_id = live_member_name.person and m.deleted_at is null)
$$;
revoke execute on function identity.live_member_name(uuid, uuid)
  from public, anon, authenticated, service_role, jovi_api;

-- As the caller: is the caller a live member of the business now? The API asks it before the
-- Idempotency-Key and the rate limits, so a removed person spends no business count.
create function support.sender_is_member(business uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null
     and coalesce(sender_is_member.business = any (platform.my_business_ids()), false)
$$;
revoke execute on function support.sender_is_member(uuid)
  from public, anon, authenticated, service_role;
grant execute on function support.sender_is_member(uuid) to jovi_api;

-- As the caller (jovi_api with the caller's claims). Membership is checked live, so a person
-- removed after their token was issued gets not_found. Saves the row and its FeedbackSent event
-- in one transaction. A text over the check fails with 23514 (the API checks it first).
create function support.send_feedback(business uuid, feedback_text text, screen text,
                                      app_version text, device text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  saved support.feedback;
begin
  if auth.uid() is null
     or not (send_feedback.business = any (platform.my_business_ids())) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  insert into support.feedback (business_id, user_id, text, screen, app_version, device)
  values (send_feedback.business, auth.uid(), send_feedback.feedback_text, send_feedback.screen,
          send_feedback.app_version, send_feedback.device)
  returning * into saved;
  perform platform.add_event(saved.business_id, 'FeedbackSent', saved.created_at,
                             jsonb_build_object('feedbackId', saved.id));
  return jsonb_build_object('outcome', 'sent', 'id', saved.id, 'created_at', saved.created_at);
end
$$;
revoke execute on function support.send_feedback(uuid, text, text, text, text)
  from public, anon, authenticated, service_role;
grant execute on function support.send_feedback(uuid, text, text, text, text) to jovi_api;

-- With no caller (the FeedbackSent listener): what the support email says. The sender's name is
-- null once they were removed from the business.
create function support.feedback_email(feedback uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select jsonb_build_object(
       'outcome', 'found', 'feedbackId', f.id,
       'businessId', f.business_id, 'businessName', identity.business_name(f.business_id),
       'senderId', f.user_id, 'senderName', identity.live_member_name(f.business_id, f.user_id),
       'screen', f.screen, 'appVersion', f.app_version, 'device', f.device, 'text', f.text,
       'createdAt', f.created_at)
       from support.feedback f where f.id = feedback_email.feedback),
    jsonb_build_object('outcome', 'not_found'))
$$;
revoke execute on function support.feedback_email(uuid)
  from public, anon, authenticated, service_role;
grant execute on function support.feedback_email(uuid) to jovi_api;
