-- Every pick belongs to a real person (B270). Spec: agent-os/specs/2026-12-19-0615-picked-places-hardening

-- A pick is a 24-hour cache, not business data: an orphan costs at most one paid Places call.
-- None should exist (a pick needs job.create, so a member, so a user). The audit trigger logs any.
delete from jobs.picked_places p
 where not exists (select 1 from identity.users u where u.id = p.user_id);

-- Not valid: new rows are checked now, the scan runs in its own later migration. On delete
-- cascade: a short-lived cache of personal values must never block erasing a person.
alter table jobs.picked_places
  add constraint picked_places_user foreign key (user_id)
  references identity.users (id) on delete cascade not valid;
