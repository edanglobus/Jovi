-- B37 fix: the refuse_password trigger on auth.users runs as the caller. Supabase Auth inserts users
-- as supabase_auth_admin, which had no execute right, so every sign-up failed with 500 on hosted.
-- Spec: agent-os/specs/2026-12-15-0510-login-without-sms (shape.md "B37 build")
grant execute on function identity.refuse_auth_password() to supabase_auth_admin;
