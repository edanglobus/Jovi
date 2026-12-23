-- One open invite per email in a business (B477), like invites_open_phone.
create unique index if not exists invites_open_email on identity.invites (business_id, email)
  where deleted_at is null and used_at is null;
