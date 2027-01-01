-- B624 acceptance in the database: private notes and days off of a tech.
-- Spec: agent-os/specs/2026-12-26-0100-team-notes-days-off
begin;
create extension if not exists pgtap with schema extensions;
select plan(28);

create function pg_temp.id(tag text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000000624' || tag)::uuid
$$;
-- Olive owns Key Pro, where Dani is a tech. Bob is another business's.
insert into auth.users (id, phone, phone_confirmed_at) values
  (pg_temp.id('a00'), '+15550062400', now()), (pg_temp.id('a01'), '+15550062401', now()),
  (pg_temp.id('b00'), '+15550062410', now());
insert into identity.users (id, phone, name) values
  (pg_temp.id('a00'), '+15550062400', 'Olive'), (pg_temp.id('a01'), '+15550062401', 'Dani'),
  (pg_temp.id('b00'), '+15550062410', 'Bob');
insert into identity.businesses (id, name, time_zone) values
  (pg_temp.id('00a'), 'Key Pro', 'America/Chicago'), (pg_temp.id('00b'), 'Bob Locks', 'America/Chicago');
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('ad0'), pg_temp.id('00a'), 'owner', 'Owner'), (pg_temp.id('ad1'), pg_temp.id('00a'), 'technician', 'Technician'),
  (pg_temp.id('bd0'), pg_temp.id('00b'), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id('00a'), pg_temp.id('ad0'), key from identity.permissions where key <> 'job.accept'
  union all select pg_temp.id('00b'), pg_temp.id('bd0'), key from identity.permissions
  union all select pg_temp.id('00a'), pg_temp.id('ad1'), 'job.accept';
insert into identity.memberships (business_id, user_id, role_id) values
  (pg_temp.id('00a'), pg_temp.id('a00'), pg_temp.id('ad0')), (pg_temp.id('00a'), pg_temp.id('a01'), pg_temp.id('ad1')),
  (pg_temp.id('00b'), pg_temp.id('b00'), pg_temp.id('bd0'));

create function pg_temp.act_as(person text) returns void language sql as $$
  select set_config('request.jwt.claims',
                    json_build_object('sub', pg_temp.id(person), 'role', 'authenticated')::text, true)
$$;
create function pg_temp.note(member text, notes text) returns jsonb language sql as $$
  select identity.set_member_notes(pg_temp.id('00a'), pg_temp.id(member), notes)
$$;
create function pg_temp.off(tag text, member text, first_day date, last_day date) returns jsonb language sql as $$
  select identity.add_time_off(pg_temp.id('00a'), pg_temp.id(tag), pg_temp.id(member), first_day, last_day)
$$;
create function pg_temp.notes_of_dani() returns text language sql as $$
  select m ->> 'notes' from jsonb_array_elements(identity.team_members(pg_temp.id('00a'))) m
   where m ->> 'user_id' = pg_temp.id('a01')::text
$$;

select pg_temp.act_as('a00');
select is(pg_temp.note('a01', '  Has the van keys ') ->> 'notes', 'Has the van keys', 'Given notes, then they are saved trimmed');
select is(pg_temp.notes_of_dani(), 'Has the van keys', 'And the team list has them');
select is(pg_temp.note('b00', 'x') ->> 'outcome', 'not_found', 'Given a person of another business, then not found');

select is(pg_temp.off('f01', 'a01', '2027-01-04', '2027-01-08') ->> 'outcome', 'saved', 'Given two days, then the days off are saved');
select is(pg_temp.off('f01', 'a01', '2027-01-04', '2027-01-08') ->> 'outcome', 'saved', 'The same request again answers them');
select is((select count(*)::integer from identity.time_off), 1, 'And adds nothing');
select is(pg_temp.off('f01', 'a01', '2027-02-01', '2027-02-02') ->> 'outcome', 'id_taken', 'Other days with the same id are refused');
select is(pg_temp.off('f02', 'a01', '2027-01-08', '2027-01-10') ->> 'outcome', 'overlaps', 'Given days that share one, then refused');
select is(pg_temp.off('f03', 'a01', '2027-01-09', '2027-01-09') ->> 'outcome', 'saved', 'The next day alone is fine');
select is(pg_temp.off('f04', 'b00', '2027-01-04', '2027-01-08') ->> 'outcome', 'not_found', 'Another business''s person is not found');
select throws_ok($$ select pg_temp.off('f05', 'a01', '2027-03-02', '2027-03-01') $$, '23514', null, 'A last day before the first is refused');
select throws_ok($$ select pg_temp.off('f05', 'a01', '2027-03-02', '2028-03-02') $$, '23514', null, 'And more than a year');

create function pg_temp.first_days(from_day date) returns text language sql as $$
  select string_agg(t ->> 'first_day', ',') from jsonb_array_elements(identity.list_time_off(pg_temp.id('00a'), from_day)) t
$$;
select is(array[pg_temp.first_days('2027-01-08'), pg_temp.first_days('2027-01-09'), pg_temp.first_days('2027-01-10')],
          array['2027-01-04,2027-01-09', '2027-01-09', null], 'The list has only what ends on that day or later');

select pg_temp.act_as('a01');
select throws_ok($$ select pg_temp.note('a01', 'mine') $$, '42501', null, 'A tech can not write notes');
select throws_ok($$ select pg_temp.off('f06', 'a01', '2027-05-01', '2027-05-01') $$, '42501', null, 'Nor add days off');
select throws_ok($$ select identity.list_time_off(pg_temp.id('00a'), '2027-01-01') $$, '42501', null, 'Nor list the team''s');
select throws_ok($$ select identity.team_members(pg_temp.id('00a')) $$, '42501', null, 'Nor read the team list, where the notes are');
set local role authenticated;
select is((select count(*)::integer from identity.member_notes), 0, 'And no row of the notes table is theirs to read');
select is((select count(*)::integer from identity.time_off), 0, 'Nor of the days off table');
reset role;

select pg_temp.act_as('b00');
select throws_ok($$ select pg_temp.note('a01', 'x') $$, '42501', null, 'Given the owner of another business, then no notes here');
select throws_ok($$ select pg_temp.off('f07', 'a01', '2027-05-01', '2027-05-01') $$, '42501', null, 'Nor days off');
select throws_ok($$ select identity.list_time_off(pg_temp.id('00a'), '2027-01-01') $$, '42501', null, 'Nor the list');
select throws_ok($$ select identity.remove_time_off(pg_temp.id('00a'), pg_temp.id('f03')) $$, '42501', null, 'Nor a removal');
select identity.remove_time_off(pg_temp.id('00b'), pg_temp.id('f03'));
select is((select count(*)::integer from identity.time_off), 2, 'And asked through their own business, the row stays');

select pg_temp.act_as('a00');
select identity.remove_time_off(pg_temp.id('00a'), pg_temp.id('f03'));
select is(pg_temp.first_days('2027-01-01'), '2027-01-04', 'Given days off are removed, then the list goes on without them');

select is(pg_temp.note('a01', '   ') ->> 'notes', null, 'Given blank notes, then the notes are cleared');
select pg_temp.note('a01', 'Has the van keys');

select identity.disable_member(pg_temp.id('00a'), pg_temp.id('a01'));
select identity.erase_member(pg_temp.id('00a'), pg_temp.id('a01'));
select is((select count(*)::integer from identity.member_notes) + (select count(*)::integer from identity.time_off), 0,
          'Given the tech is erased, then the notes and days off are gone');
-- A whole day in quotes, so a row written in January 2027 (its created_at) does not count.
select is(
  (select count(*)::integer from audit.log l
    where l.table_name in ('identity.member_notes', 'identity.time_off')
      and (coalesce(l.before::text, '') || coalesce(l.after::text, '')) ~ 'van keys|"2027-01-[0-9]{2}"'),
  0, 'The audit log never held them');
select * from finish();
rollback;
