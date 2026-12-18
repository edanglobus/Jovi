-- B262: validates the check added not valid in 20261218233000 (its own transaction, so the scan
-- doesn't hold the add's lock). Spec: agent-os/specs/2026-12-18-2330-new-device-login
alter table audit.login_events validate constraint login_events_device_hmac;
