-- The foreign key on jobs.picked_places.user_id needs an index that starts with its column
-- (schema_rules.sql check 2); the unique key starts with business_id (B270).
-- Spec: agent-os/specs/2026-12-19-0615-picked-places-hardening
create index if not exists picked_places_user on jobs.picked_places (user_id);
