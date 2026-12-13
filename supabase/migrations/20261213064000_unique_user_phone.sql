-- One person, one phone: login is phone + code and invites find people by phone (B33).
-- Spec: agent-os/specs/2026-12-13-0640-unique-user-phone
-- Only live rows: a removed person frees the phone. Phones are already E.164, so text is the key.
create unique index users_phone_live on identity.users (phone) where deleted_at is null;
