-- B477 acceptance: invite by text, WhatsApp or email.
-- Spec: agent-os/specs/2026-12-22-2345-invite-channels
begin;
create extension if not exists pgtap with schema extensions;
select plan(43);

-- Fixtures, written as the database owner. Olive owns Key Pro (default 40%), Ann is its tech and
-- logs in with ann@example.com, Bob owns Bob Locks. Tia has an account with her own phone.
insert into auth.users (id) values
  ('00000000-0000-0000-0000-0000000477a0'), ('00000000-0000-0000-0000-0000000477a1'),
  ('00000000-0000-0000-0000-0000000477b0'), ('00000000-0000-0000-0000-0000000477c1'),
  ('00000000-0000-0000-0000-0000000477c2');
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000477a0', '+15550477010', 'Olive'),
  ('00000000-0000-0000-0000-0000000477a1', '+15550477011', 'Ann'),
  ('00000000-0000-0000-0000-0000000477b0', '+15550477020', 'Bob'),
  ('00000000-0000-0000-0000-0000000477c1', '+15550477031', 'Tia'),
  ('00000000-0000-0000-0000-0000000477c2', null, null);
insert into identity.user_logins (user_id, email) values
  ('00000000-0000-0000-0000-0000000477a1', 'ann@example.com'),
  ('00000000-0000-0000-0000-0000000477c1', 'tia@example.com'),
  ('00000000-0000-0000-0000-0000000477c2', 'nia@example.com');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000004770a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000004770b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000477ad', '00000000-0000-0000-0000-00000004770a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000477ae', '00000000-0000-0000-0000-00000004770a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000477bd', '00000000-0000-0000-0000-00000004770b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000004770a'::uuid, '00000000-0000-0000-0000-0000000477ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000004770b', '00000000-0000-0000-0000-0000000477bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000004770a', '00000000-0000-0000-0000-0000000477ae', 'job.accept';
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  ('00000000-0000-0000-0000-00000004770a', '00000000-0000-0000-0000-0000000477a0', '00000000-0000-0000-0000-0000000477ad', null),
  ('00000000-0000-0000-0000-00000004770a', '00000000-0000-0000-0000-0000000477a1', '00000000-0000-0000-0000-0000000477ae', 35),
  ('00000000-0000-0000-0000-00000004770b', '00000000-0000-0000-0000-0000000477b0', '00000000-0000-0000-0000-0000000477bd', null);

grant usage on schema extensions to jovi_api;
create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;
create function pg_temp.hash(token text) returns bytea language sql as $$
  select sha256(convert_to(token, 'UTF8'))
$$;
grant execute on function pg_temp.hash(text) to jovi_api;
-- One invite into Key Pro as the current caller.
create function pg_temp.ask(channel text, phone text, email text, name text, token text)
returns jsonb language sql as $$
  select identity.create_invite('00000000-0000-0000-0000-00000004770a', channel, phone, email,
                                name, null, pg_temp.hash(token))
$$;
grant execute on function pg_temp.ask(text, text, text, text, text) to jovi_api;
create function pg_temp.is_open(token text) returns boolean language sql as $$
  select deleted_at is null and used_at is null from identity.invites
   where token_hash = pg_temp.hash(token)
$$;

-- Making one

select pg_temp.as_caller('00000000-0000-0000-0000-0000000477a0');
create temp table made as select pg_temp.ask('email', null, 'dan@example.com', 'Dan', 'dan-1') as answer;
select is((select answer ->> 'outcome' from made), 'created', 'an owner invites by email');
select is((select answer #>> '{invite,email}' from made), 'dan@example.com', 'the answer has the email');
select is((select answer #>> '{invite,channel}' from made), 'email', 'and the channel');
select is((select answer #>> '{invite,phone}' from made), null, 'and no phone');
select is((select answer ->> 'business_name' from made), 'Key Pro', 'and the business name, for the email');
select is(pg_temp.ask('whatsapp', '+15550477041', null, 'Wes', 'wes-1') #>> '{invite,channel}',
  'whatsapp', 'WhatsApp takes a phone');
select is(identity.create_invite('00000000-0000-0000-0000-00000004770a', null, '+15550477042', null, 'Old', null,
  pg_temp.hash('old-1')) ->> 'outcome', 'created', 'a call with a phone and no channel works as before');
select throws_ok($$select pg_temp.ask('email', '+15550477043', null, 'Eve', 'eve-1')$$, '23514', null,
  'the email channel needs an email');
select throws_ok($$select pg_temp.ask('text', null, 'eve@example.com', 'Eve', 'eve-2')$$, '23514', null,
  'text needs a phone');
select throws_ok($$select pg_temp.ask('text', null, null, 'Eve', 'eve-3')$$, '23514', null,
  'no contact at all is refused');
select throws_ok($$select pg_temp.ask('email', null, 'Eve@Example.com', 'Eve', 'eve-4')$$, '23514', null,
  'an email is lower case');
select throws_ok($$select pg_temp.ask('fax', '+15550477043', null, 'Eve', 'eve-5')$$, '23514', null,
  'an unknown channel is refused');

-- One open invite per email, and members

select is(pg_temp.ask('email', null, 'dan@example.com', 'Dan', 'dan-2') ->> 'outcome', 'created',
  'the same email can be invited again');
reset role;
select ok(not pg_temp.is_open('dan-1'), 'the older invite to that email is closed');
select ok(pg_temp.is_open('dan-2'), 'the newer one is open');
select pg_temp.as_caller('00000000-0000-0000-0000-0000000477a0');
select is(pg_temp.ask('email', null, 'ann@example.com', 'Ann', 'ann-1') ->> 'outcome', 'already_member',
  'an active member is found by login email');
select is(pg_temp.ask('text', '+15550477011', null, 'Ann', 'ann-2') ->> 'outcome', 'already_member',
  'and by phone');
select is(pg_temp.ask('email', null, 'tia@example.com', 'Tia', 'tia-1') ->> 'outcome', 'created',
  'a person with an account who is not in this business looks like anyone else');

-- The list

select is((select i ->> 'channel' from jsonb_array_elements(
    identity.pending_invites('00000000-0000-0000-0000-00000004770a')) i
  where i ->> 'email' = 'dan@example.com'), 'email', 'the list has the email and the channel');

-- Resend

create temp table wes as select (i ->> 'id')::uuid as id from jsonb_array_elements(
  identity.pending_invites('00000000-0000-0000-0000-00000004770a')) i where i ->> 'name' = 'Wes';
create temp table again as select identity.resend_invite('00000000-0000-0000-0000-00000004770a',
  (select id from wes), 'email', null, 'wes@example.com', pg_temp.hash('wes-2')) as answer;
select is((select answer ->> 'outcome' from again), 'resent', 'a resend may change the way');
select is((select answer -> 'invite' ->> 'email' from again), 'wes@example.com', 'to an email');
select is((select answer -> 'invite' ->> 'phone' from again), null, 'the old phone is left behind');
select is(identity.preview_invite(pg_temp.hash('wes-1')), null, 'the old link stopped');
select is(identity.preview_invite(pg_temp.hash('wes-2')) ->> 'business_name', 'Key Pro', 'the new one works');
select ok((identity.preview_invite(pg_temp.hash('wes-2')) ->> 'expires_at')::timestamptz > now(),
  'the preview says until when');
select is(identity.resend_invite('00000000-0000-0000-0000-00000004770a',
    (select (answer #>> '{invite,id}')::uuid from again), null, null, null, pg_temp.hash('wes-3'))
  #>> '{invite,channel}', 'email', 'with no channel it goes the same way again');
select is(identity.resend_invite('00000000-0000-0000-0000-00000004770a',
    (select (i ->> 'id')::uuid from jsonb_array_elements(
       identity.pending_invites('00000000-0000-0000-0000-00000004770a')) i where i ->> 'name' = 'Wes'),
    'email', null, 'dan@example.com', pg_temp.hash('wes-4')) ->> 'outcome', 'resent',
  'a resend to a contact with an open invite');
reset role;
select ok(not pg_temp.is_open('dan-2'), 'closes that invite too');

-- Who may

select pg_temp.as_caller('00000000-0000-0000-0000-0000000477a1');
select throws_ok($$select pg_temp.ask('email', null, 'x@example.com', 'X', 'x-1')$$, '42501', null,
  'a tech may not invite');
select pg_temp.as_caller('00000000-0000-0000-0000-0000000477b0');
select throws_ok($$select pg_temp.ask('email', null, 'x@example.com', 'X', 'x-2')$$, '42501', null,
  'nor an owner of another business');
select throws_ok(format($$select identity.resend_invite('00000000-0000-0000-0000-00000004770a', %L, 'email',
  null, 'x@example.com', pg_temp.hash('x-3'))$$, (select id from wes)), '42501', null,
  'nor may they resend');

-- Joining with no phone on the invite

select pg_temp.as_caller('00000000-0000-0000-0000-0000000477c1');
select is(identity.join_invite(pg_temp.hash('tia-1')) ->> 'outcome', 'joined', 'the email invite joins');
reset role;
select is((select phone from identity.users where id = '00000000-0000-0000-0000-0000000477c1'),
  '+15550477031', 'their own phone is unchanged');
select is((select tech_percent::int from identity.memberships
            where user_id = '00000000-0000-0000-0000-0000000477c1'), 40, 'with the share of the invite');

-- Ending a membership closes an open invite to the login email, and an erase clears the address

select pg_temp.as_caller('00000000-0000-0000-0000-0000000477c2');
select identity.join_invite(pg_temp.hash('old-1'));
reset role;
insert into identity.invites (business_id, email, channel, name, tech_percent, token_hash, expires_at, invited_by)
values
  ('00000000-0000-0000-0000-00000004770a', 'tia@example.com', 'email', 'Tia', 40, pg_temp.hash('tia-2'),
   now() + interval '1 day', '00000000-0000-0000-0000-0000000477a0'),
  ('00000000-0000-0000-0000-00000004770a', 'nia@example.com', 'email', 'Nia', 40, pg_temp.hash('nia-2'),
   now() + interval '1 day', '00000000-0000-0000-0000-0000000477a0'),
  ('00000000-0000-0000-0000-00000004770b', 'nia@example.com', 'email', 'Nia', 40, pg_temp.hash('nia-3'),
   now() + interval '1 day', '00000000-0000-0000-0000-0000000477b0');
select pg_temp.as_caller('00000000-0000-0000-0000-0000000477a0');
select identity.disable_member('00000000-0000-0000-0000-00000004770a', '00000000-0000-0000-0000-0000000477c1');
reset role;
select ok(not pg_temp.is_open('tia-2'), 'turning a tech off closes an open invite to their email');
insert into identity.invites (business_id, email, channel, name, tech_percent, token_hash, expires_at, invited_by)
values ('00000000-0000-0000-0000-00000004770a', 'tia@example.com', 'email', 'Tia', 40, pg_temp.hash('tia-3'),
        now() + interval '1 day', '00000000-0000-0000-0000-0000000477a0');
select identity.erase_member_data('00000000-0000-0000-0000-00000004770a',
  '00000000-0000-0000-0000-0000000477c1', now());
select ok(not pg_temp.is_open('tia-3'), 'and so does the owner erasing them');
select pg_temp.as_caller('00000000-0000-0000-0000-0000000477c2');
select identity.leave_business('00000000-0000-0000-0000-00000004770a');
reset role;
select ok(not pg_temp.is_open('nia-2') and pg_temp.is_open('nia-3'),
  'leaving closes the one of that business only');
-- As the database owner: the API reaches it only through its code check (B391).
select identity.delete_my_account();
select is((select count(*)::int from identity.invites
            where email = 'nia@example.com' or (token_hash = pg_temp.hash('nia-3') and name is not null)),
  0, 'deleting the account clears the email from every invite');
select ok(not pg_temp.is_open('nia-3'), 'and closes them');

-- Where the invite they joined with went counts too, not only their own phone and email
-- (agent-os/specs/2026-12-26-1615-phone-any-country). Kay joins A by an email that is not hers.
insert into auth.users (id) values ('00000000-0000-0000-0000-0000000477c3');
insert into identity.users (id, name) values ('00000000-0000-0000-0000-0000000477c3', 'Kay');
select pg_temp.as_caller('00000000-0000-0000-0000-0000000477a0');
select pg_temp.ask('email', null, 'shop@example.com', 'Kay', 'kay-1');
select pg_temp.as_caller('00000000-0000-0000-0000-0000000477c3');
select identity.join_invite(pg_temp.hash('kay-1'), '+15550477055');
reset role;
insert into identity.invites (business_id, phone, email, channel, name, tech_percent, token_hash, expires_at, invited_by)
values
  ('00000000-0000-0000-0000-00000004770a', null, 'shop@example.com', 'email', 'Kay', 40, pg_temp.hash('kay-2'),
   now() + interval '1 day', '00000000-0000-0000-0000-0000000477a0'),
  ('00000000-0000-0000-0000-00000004770a', '+15550477055', null, 'text', 'Moe', 40, pg_temp.hash('moe-1'),
   now() + interval '1 day', '00000000-0000-0000-0000-0000000477a0'),
  ('00000000-0000-0000-0000-00000004770b', null, 'shop@example.com', 'email', 'Kay', 40, pg_temp.hash('kay-3'),
   now() + interval '1 day', '00000000-0000-0000-0000-0000000477b0'),
  ('00000000-0000-0000-0000-00000004770a', '+15550477056', null, 'text', 'Lea', 40, pg_temp.hash('lea-1'),
   now() + interval '1 day', '00000000-0000-0000-0000-0000000477a0');
select pg_temp.as_caller('00000000-0000-0000-0000-0000000477c3');
select identity.leave_business('00000000-0000-0000-0000-00000004770a');
reset role;
select ok(not pg_temp.is_open('kay-2'), 'leaving closes a second link to where the first one went');
select ok(not pg_temp.is_open('moe-1'), 'also one meant for another person who shares the phone: the leaver can read it');
select ok(pg_temp.is_open('kay-3'), 'not the one of another business');
select ok(pg_temp.is_open('lea-1'), 'and not another person''s');

select * from finish();
rollback;
