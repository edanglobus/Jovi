# References

- `agent-os/product/reference/product-spec.md` 2 (phone + SMS code login), F18 (invite by phone)
- `agent-os/specs/2026-12-13-0640-unique-user-phone/shape.md` (why B36 exists)
- PR #28 security review (keep phones in sync, clear the auth phone on remove)
- Supabase Auth stores `auth.users.phone` without the leading `+`; `phone_confirmed_at` marks it verified
