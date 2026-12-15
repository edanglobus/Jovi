# Tasks: web session hardening (B163)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation (`shape.md` with the GoTrue hand check for B107)
- [ ] 2. Write failing tests (red): `"network"` answer in `apps/web/test/auth.fake.ts` (`WebSessionAnswers` start, refresh list, logOut); new lines in `apps/web/src/features/auth/web-session.test.ts`; change B118's "the next session read asks again" test to read after 30 s (behavior change named in this spec, not a weaker test)
- [ ] 3. `supabase-auth-client.ts` `rememberedOn().open()`: keep the failure time, no call before `REFRESH_RETRY_MS` has passed; `web-session.ts` only if a network test fails
- [ ] 4. Docs: B118 `acceptance.md` open line points to B163 (asks again after 30 s); `standards/web/app.md` session line if it names the open retry; `infra/README.md` B107 note links the hand check in this spec's `shape.md`
- [ ] 5. `pnpm verify` green, reviewers (code, spec-verifier, security: auth), retro, PR ready

## Hand check (not for autopilot)

- Edan or B107: the eight GoTrue checks in `shape.md`, on `supabase start` and the hosted dev
  project, before the flag goes on. Result in the B107 PR body
