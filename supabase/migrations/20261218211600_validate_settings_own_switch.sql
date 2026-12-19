-- B257: validates the check added not valid in 20261218211500 (its own transaction, so the scan
-- doesn't hold the add's lock). Spec: agent-os/specs/2026-12-18-2115-offer-canceled-switch
alter table messaging.settings validate constraint settings_own_switch;
