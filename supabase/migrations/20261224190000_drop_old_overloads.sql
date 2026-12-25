-- B576: drops three functions kept only so an older API version could run next to a newer
-- database. The API calls the ones with more arguments. No table, column or row changes.
-- Spec: agent-os/specs/2026-12-24-0641-email-change-limit

-- The API calls the one with only_who (B501).
drop function dispatch.send_offers(uuid, uuid, uuid[]);
-- The API calls the ones with the channel and the email (B477).
drop function identity.create_invite(uuid, text, text, smallint, bytea);
drop function identity.resend_invite(uuid, uuid, bytea);
