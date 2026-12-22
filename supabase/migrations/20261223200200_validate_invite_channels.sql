-- The checks 20261223200000 added as not valid (B477).
alter table identity.invites validate constraint invites_email_check;
alter table identity.invites validate constraint invites_channel_check;
alter table identity.invites validate constraint invites_open_has_contact;
