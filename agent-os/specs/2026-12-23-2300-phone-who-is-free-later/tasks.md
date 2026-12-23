# Tasks: the phone's New job shows who is free later (B567)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-23

Traces: `product-spec.md` F2 ("Owner picks one tech, several, or all"), F11 (job times and lengths) and F17
("unavailable tech gets no offers"). The form is the one Edan approved for B379 on 2026-12-22.

- [x] 1. Spec. No contract change
- [x] 2. Red (`test-writer`): `packages/shared/src/who-takes-it.test.ts`, phone `free-at.test.ts` (TanStack's
      `QueryObserver` and fake timers) and `who-later.test.ts` (view, rows, button, send), answers in `fake-new-job.ts`
- [x] 3. Green: `laterTime`, `freeThen` and `waitUntil` in shared; the web uses them, its tests unchanged
- [x] 4. Green: phone `free-at.ts`, `who.ts`, `hooks/use-free-at.ts`, `hooks/use-new-job.ts`, one line in `en.ts`
- [x] 5. Docs: the New job line in `apps/mobile/AGENTS.md`; "done in B567" by B499's Follow-up and in B379's Out of scope
- [x] 6. App size under `bundle-limit.json`, web first load budget, `pnpm verify`, reviews, retro, PR ready

`when-and-who.test.ts` has 2 lines for a later time ("no count", "then no line"). They pass no answer, so they stay true
and unchanged: that is "not known".
