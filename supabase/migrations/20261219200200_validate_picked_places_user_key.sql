-- Own transaction, so the scan doesn't hold the add's lock (B270).
-- Spec: agent-os/specs/2026-12-19-0615-picked-places-hardening
alter table jobs.picked_places validate constraint picked_places_user;
