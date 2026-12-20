-- B184: new record ids are UUIDv7 (RFC 9562 5.7): 48-bit Unix ms, version 7, variant 10, the rest
-- random. They sort by the time they were made, so new rows land at the right end of the primary
-- key index. Old ids stay as they are. Postgres 15/16 has no native uuidv7().
-- Spec: agent-os/specs/2026-12-19-1030-uuidv7-ids

-- Altering busy tables' defaults takes a short lock: give up rather than queue behind a long query.
set local lock_timeout = '5s';

-- gen_random_uuid() bytes (version 4, variant 10) with the first 6 bytes replaced by the ms and
-- version bits 0100 turned into 0111 (bits 52 and 53). Reads no table.
create function platform.uuid_v7() returns uuid
language sql volatile security invoker set search_path = '' as $$
  select encode(
    set_bit(
      set_bit(
        overlay(
          uuid_send(gen_random_uuid())
          placing substring(int8send(floor(extract(epoch from clock_timestamp()) * 1000)::bigint)
                            from 3)
          from 1 for 6),
        52, 1),
      53, 1),
    'hex')::uuid
$$;

-- A column default runs as the role that inserts: every role that inserts rows, directly or
-- through an invoker function, may call it. Not anon.
revoke execute on function platform.uuid_v7() from public, anon;
grant execute on function platform.uuid_v7() to authenticated, service_role, jovi_api;

-- Every `id uuid` column that defaulted to gen_random_uuid(). Sets the default only: no row is
-- rewritten and the lock is short. files.attachments has no default (the phone makes the id).
alter table analytics.monthly_goals alter column id set default platform.uuid_v7();
alter table analytics.monthly_stats alter column id set default platform.uuid_v7();
alter table audit.log alter column id set default platform.uuid_v7();
alter table audit.login_events alter column id set default platform.uuid_v7();
alter table customers.customers alter column id set default platform.uuid_v7();
alter table dispatch.availability alter column id set default platform.uuid_v7();
alter table dispatch.hand_backs alter column id set default platform.uuid_v7();
alter table dispatch.job_offers alter column id set default platform.uuid_v7();
alter table identity.businesses alter column id set default platform.uuid_v7();
alter table identity.email_codes alter column id set default platform.uuid_v7();
alter table identity.invites alter column id set default platform.uuid_v7();
alter table identity.login_attempts alter column id set default platform.uuid_v7();
alter table identity.memberships alter column id set default platform.uuid_v7();
alter table identity.role_permissions alter column id set default platform.uuid_v7();
alter table identity.roles alter column id set default platform.uuid_v7();
alter table identity.sms_codes alter column id set default platform.uuid_v7();
alter table jobs.job_events alter column id set default platform.uuid_v7();
alter table jobs.job_parts alter column id set default platform.uuid_v7();
alter table jobs.job_places alter column id set default platform.uuid_v7();
alter table jobs.job_types alter column id set default platform.uuid_v7();
alter table jobs.picked_places alter column id set default platform.uuid_v7();
alter table jobs.saved_filters alter column id set default platform.uuid_v7();
alter table ledger.entries alter column id set default platform.uuid_v7();
alter table ledger.fix_requests alter column id set default platform.uuid_v7();
alter table ledger.settlement_entries alter column id set default platform.uuid_v7();
alter table ledger.settlements alter column id set default platform.uuid_v7();
alter table messaging.email_suppressions alter column id set default platform.uuid_v7();
alter table messaging.notifications alter column id set default platform.uuid_v7();
alter table messaging.quiet_hours alter column id set default platform.uuid_v7();
alter table messaging.review_requests alter column id set default platform.uuid_v7();
alter table messaging.settings alter column id set default platform.uuid_v7();
alter table platform.idempotency_keys alter column id set default platform.uuid_v7();
alter table platform.outbox alter column id set default platform.uuid_v7();
alter table platform.queue alter column id set default platform.uuid_v7();
