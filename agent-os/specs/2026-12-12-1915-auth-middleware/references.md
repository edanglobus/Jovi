# References

- `product-spec.md` 8.6 (JWT claims, deny by default, tenant isolation), 8.4 (a tech can serve many)
- B03 spec `2026-12-12-1540-db-baseline` (helpers read `business_id` and `permissions` claims)
- Supabase docs: custom access token hook (input `user_id`, `claims`; output `{ claims }`; grant
  to `supabase_auth_admin`), JWTs (JWKS at `/auth/v1/.well-known/jwks.json`, issuer `/auth/v1`)
