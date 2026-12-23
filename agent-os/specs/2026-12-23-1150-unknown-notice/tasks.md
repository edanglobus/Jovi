# Tasks: A notice kind the app does not know (B511)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-23

- [x] 1. Save spec documentation
- [ ] 2. Failing tests from `acceptance.md` (red). Web and phone settings tests read their answers through `createApiClient` with a fake `fetch`, or parse with `reads`: a fake that skips the schema proves nothing
- [ ] 3. Shared: `reads` in `route.ts` and `client.ts` (types too), the tolerant schemas and types in `messaging.ts`, exports, the comment at `pushChannels`; `pnpm contract` for the description
- [ ] 4. Phone: words, `rowTitle`, `tapAction`, types in `inbox.ts` and `tech-job/offer.ts`
- [ ] 5. Web: words and types in `features/notifications`
- [ ] 6. `http-contract.md`: `reads` under "Input, output, errors"; under Versions, a new value in an answer's enum breaks old apps unless the route's `reads` takes it
- [ ] 7. `code-reviewer`, `spec-verifier`, `pnpm verify` green, retro done, PR ready
