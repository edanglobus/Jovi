# Tasks: Push follow-ups at sign out (B388)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-22

Traces: backlog B388, product-spec F17 and 8.6, approved spec `2026-12-22-0900-phone-push-signup`.

- [x] 1. Save spec documentation; read-fails risk in the B359 `shape.md`
- [ ] 2. Red (`test-writer`): `push-sign-up.test.ts` from `acceptance.md`; `stopDelivery` on the port, the fake (records, can fail) and `unavailablePushDevice` so the tests compile
- [ ] 3. `push-sign-up.ts`: one retry, `stopDelivery` beside the remove, late stop, next read waits for a stop
- [ ] 4. `push-sign-up.ts`: 10 s cap on each `setChannel` and `setButtons`
- [ ] 5. `expo-push-device.ts`: auto-registration off, then unregister, also when the first fails
- [ ] 6. `apps/mobile/AGENTS.md` push line: sign out also stops delivery on the phone
- [ ] 7. `pnpm verify` green, reviews, retro, PR ready
