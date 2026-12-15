# Acceptance: Disable a tech closes only that business (B117)

Sources: `reference/v0-acceptance.md` Security ("Disabling a tech blocks that business at once;
their sessions end only if they have no other active business (Edan, issue 52)"),
`reference/product-spec.md` 8.6 (same words; code checks actions, never roles). Database lines
become pgTAP in `supabase/tests/disable_one_business.sql`. B29 lines in
`supabase/tests/disable_tech.sql` keep passing (Ann is only in Key Pro, so her sessions still go).

## Database

- [ ] Given a tech also active in another business, when the owner disables them, then their membership in this business is not active and every session and refresh token of that person stays
- [ ] Given a tech also active in another business, when the owner disables them, then with their old token they read no rows of this business and still read the other business's rows
- [ ] Given a tech also active in another business, when the owner disables them, then the answer is the same as B29 (`disabled`, member not active) and the open invite for their phone in this business stops working
- [ ] Given a tech whose only other membership is disabled, when the owner disables them, then every session and refresh token of that person is gone
- [ ] Given a tech whose only other membership is removed, when the owner disables them, then every session and refresh token of that person is gone
- [ ] Given a tech whose only other business is removed, when the owner disables them, then every session and refresh token of that person is gone
- [ ] Given a tech whose only other membership has a removed role, when the owner disables them, then every session and refresh token of that person is gone
- [ ] Given a tech with only a pending invite to another business, when the owner disables them, then every session and refresh token of that person is gone
- [ ] Given a tech also active in another business with a remembered web session, when the owner disables them, then `identity.web_session_ends_at` still answers its end time
- [ ] Given two owners disabling the same tech in their two businesses at the same time, when both calls finish, then every session and refresh token of that person is gone (the second call waits on a lock of all the person's memberships; needs two sessions, so checked by review, not pgTAP)

## Permissions

- [ ] Given the owner of the tech's other business, when they disable the tech in this business, then the database rejects it and the membership and sessions stay
- [ ] Given the disable function after this change, when its grants are checked, then only the API role can run it

## Out of scope

- A tech leaving a business on their own (B116)
- Ending only the sessions "of one business": Supabase sessions belong to a person, not a business
- Refreshing or cutting the old token's claims before its 1-hour expiry; the database already refuses them
- Devices screen with remote sign-out (later); removing a person (B46)
- Hosted check that the function owner may delete `auth.sessions` (B57)
