-- Emailed code before Delete my account (B391). The API checks the code in the same transaction
-- (identity.email_newest_code) and passes the answer in; the delete spends it, as
-- identity.erase_account_data deletes the person's code rows.
-- Spec: agent-os/specs/2026-12-22-1804-delete-account-code

-- Validated in 20261222201100.
alter table identity.email_codes drop constraint email_codes_purpose_check;
alter table identity.email_codes add constraint email_codes_purpose_check check (
  purpose in ('sign_up', 'password_reset', 'email_change', 'account_delete')
) not valid;

-- B323's delete behind the code check. An account already deleted needs no code: a repeat answers
-- the first delete.
create function identity.delete_my_account(code_ok boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if delete_my_account.code_ok is not true and not exists (
    select 1 from identity.users u where u.id = auth.uid() and u.deleted_at is not null) then
    return jsonb_build_object('outcome', 'code_invalid');
  end if;
  return identity.delete_my_account();
end
$$;

revoke execute on function identity.delete_my_account(boolean) from public, anon, authenticated;
grant execute on function identity.delete_my_account(boolean) to jovi_api;
-- No door is left without the check: only the function above runs it, as the owner.
revoke execute on function identity.delete_my_account() from jovi_api;
