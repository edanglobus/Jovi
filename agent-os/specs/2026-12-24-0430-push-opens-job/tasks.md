# Tasks: A pressed push opens its job (B389)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-24

- [x] 1. Save spec documentation
- [ ] 2. Failing tests from `acceptance.md` (red): `push-tap.test.ts` beside its code, with the fake's `arrive()`. The offer reader's two lines and the build without the module may already hold: guards
- [ ] 3. Port: `PUSH_TAP`, `showInFront` in `push-device.ts`, adapter and fake
- [ ] 4. `inbox.ts`: `openTarget`, called by `tapAction`; no existing inbox test changes
- [ ] 5. `push-tap.ts` (`createPushTaps`, `openPushTarget`, `mayShowInFront`), sharing the id check with `offer-press.ts`
- [ ] 6. `hooks/use-push-taps.ts`, the door, `_layout.tsx` (`front` shared with `use-offer-presses.ts`)
- [ ] 7. `apps/mobile/AGENTS.md`: one line on taps and pushes in front
- [ ] 8. Bundle measured under the cap; `code-reviewer`, `security-reviewer`, `spec-verifier`; `pnpm verify` green, retro, PR ready
