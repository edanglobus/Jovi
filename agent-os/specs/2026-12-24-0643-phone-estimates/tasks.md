# Tasks: estimates on the phone (B485, B597, B539, B556)

Status: approved
Spec approved by: autopilot rule (skill section 4: every line traces to product spec F16 and the approved specs below; Edan has not read this one) on 2026-12-24

Traces: product-spec F16 (light in V0) and 8.6, design `phone-estimate`, specs of B334, B333, B532 and B487.
Choices the sources leave open are autopilot's, in `shape.md`.

- [x] 1. Spec, and the contract of `getBusinessTaxRate` (not in `identityRoutes` yet)
- [ ] 2. Red: pgTAP and API of the rate; `identityRoutes`, `pnpm contract`. Green: migration, module
- [ ] 3. Red: `estimate-rules`, `estimate-writes`, `action-keys`. Green: move them down, the web imports them, its tests unchanged
- [ ] 4. Red: `estimate-flow` (build, save, send, resend, new version, by hand, changed, offline). Green
- [ ] 5. Red: `estimate-view`, `estimate-read`, permissions. Green: the screen, its route and the leave check
- [ ] 6. Red: `EstimateCard` and its place on both job pages. Green
- [ ] 7. Red: Help (B539; the shared and phone help tests change on purpose) and B556. Green
- [ ] 8. Look at it at 390 px and with large text; measure the bundle (at most 35 KB)
- [ ] 9. `apps/mobile/AGENTS.md`, `pnpm verify` green, retro, PR filled
