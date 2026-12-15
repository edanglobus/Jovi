# Tasks: New job address autocomplete (B82)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15. Every line traces to
product-spec F1 (address: autocomplete, past addresses; "Google Places autocomplete"),
v0-acceptance F1 (last address fills in, address required), product-spec 8.6 permissions and
ADR 0019 (accepted by Edan)

- [x] 1. Save spec documentation; contract `suggestAddresses`, `resolveAddress` in
      `packages/shared/src/contract/jobs.ts`, exported (not in `jobRoutes` yet)
- [x] 2. Write failing tests from `acceptance.md` (red); add both routes to `jobRoutes`, `pnpm contract`
- [x] 3. `integrations/maps`: `port.ts`, `fake.ts`, `google.ts`, `index.ts`, `maps.test.ts`
- [x] 4. `modules/jobs`: `suggest-addresses.ts`, `resolve-address.ts`, `addresses.routes.ts`;
      `createApp` `maps` dep, `server.ts` passes `createMapsProvider(config)`
- [x] 5. App: `address-suggest.ts`, `use-address-suggestions.ts`, `AddressSuggestions.tsx`,
      `en.ts` strings, wire into `NewJobScreen.tsx`
- [x] 6. `pnpm verify` green, retro done, PR ready
