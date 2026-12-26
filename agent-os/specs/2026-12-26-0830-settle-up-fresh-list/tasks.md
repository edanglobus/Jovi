# Tasks: Settle up only from a fresh list (B711)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-26. Sources: `product-spec.md` F5, and the rule Edan
approved in `2026-12-25-2330-jobs-to-settle`

- [ ] 1. Red: both screens over a fake API, as `jobs-to-settle-screen.test.ts` does
- [ ] 2. One helper for the saved line and `canSend`; Jobs to settle uses it
- [ ] 3. Money and a tech's balance use it; `canSend` is required in `SettleConfirm`
- [ ] 4. `apps/mobile/AGENTS.md` line, retro, `pnpm verify`
