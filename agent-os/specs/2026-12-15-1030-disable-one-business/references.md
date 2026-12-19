# References

- Issue 52 (Edan's decision, 2026-12-14): disabling closes only that business; sessions end
  only when no other active business is left; an old token may list the business up to 1 hour,
  the database refuses it
- `agent-os/product/reference/v0-acceptance.md` Security; `product-spec.md` 8.6
- B29 disable tech: `agent-os/specs/2026-12-13-2205-disable-tech` ("Changed later" names B117),
  migration `20261213220500_disable_tech.sql`
- B111 re-enable, current `identity.disable_member`: `20261215064000_re_enable_tech.sql`
- Active membership meaning: `platform.my_business_ids()` in `20261213113500_many_businesses.sql`
- B118 remembered web session: `20261215040000_web_sessions.sql`, `supabase/tests/web_sessions.sql`
