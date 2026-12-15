# Tasks: Tech hands back an accepted job (B115)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot; backlog B115, product spec 8.6 and F17, approved design job-flow and states-job-flow 2026-12-13) on 2026-12-15

- [x] 1. Spec: shape, acceptance, standards; contract `handBackJob` in `contract/dispatch.ts`,
      exported, not in `dispatchRoutes` yet
- [ ] 2. Red (`test-writer`): pgTAP `supabase/tests/hand_back.sql` (hand back, history, table
      append-only and RLS, offers, send again, owner notice, 42501); route test in a new
      `apps/api/src/modules/dispatch/adapters/http/hand-back.routes.db.test.ts`; add the route to
      `dispatchRoutes`, `pnpm contract`, stage `openapi.yaml`; messaging settings test for
      `job_handed_back`; mobile tests `hand-back.test.ts` and `work.test.ts` (`jobButtons`)
- [ ] 3. Green, database: migration (timestamp after `20261215090000`) with `dispatch.hand_backs`,
      `jobs.take_back`, `dispatch.hand_back`, `messaging.notify_hand_back`, offer state
      `handed_back`, replaced `send_offers`, `accept_offer`, `notify_offers`, `is_category`;
      `business_isolation.sql` definer list
- [ ] 4. Green, shared: `offerStates` and `notificationAudience` gain the new values
- [ ] 5. Green, API: `application/hand-back.ts` + repo + `hand-back.routes.ts` in
      `apps/api/src/modules/dispatch`, inside `onceOnly`
- [ ] 6. Mobile: `HAND_BACK_REASONS`, `hand-back.ts`, `hooks/use-hand-back.ts`,
      `screens/HandBackScreen.tsx`, `src/app/hand-back/[jobId].tsx`, `handBackRoute`, the
      "Give job back" button, i18n (`techJob.handBack.*`,
      `notifications.category.job_handed_back`)
- [ ] 7. Glossary row "Hand back"
- [ ] 8. `pnpm verify` green, reviews, retro, PR ready
