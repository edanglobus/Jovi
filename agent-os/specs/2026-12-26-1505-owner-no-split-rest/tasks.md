# Tasks: an owner has no split, the rest (B710), and refused jobs go on the phone (B713)

Status: approved
Spec approved by: autopilot default (words that follow Edan's B641 choice, and the refusal rule the app already has; small and
reversible, Edan can change) on 2026-12-26

- [x] 1. Save spec documentation
- [x] 2. Red: phone owner-job, past-job, business-settings, help; web new-job, help; shared rules. These tests say the old words and
      change with the spec: phone `tech-share.test.ts` ("jobs the owner does"), `ownerFollows` in shared
      `business-settings-rules.test.ts` and web `shared-rules.dom.test.tsx`, the help answer in `help.test.ts` and `help-page.dom.test.tsx`
- [x] 3. Green: `mayBeOwners` and `isOwners` to `@jovi/shared`, `ownerFollows` out
- [x] 4. Green: phone refusals (`use-owner-job.ts`, `use-past-job.ts`, `past-job-money.ts`, `use-job-money.ts`)
- [x] 5. Green: phone Owner job's share row and sheet (`owner-job.ts`, `use-owner-job.ts`, `OwnerJobScreen.tsx`)
- [x] 6. Green: phone Settings (`tech-share.ts`, `job-types.ts`)
- [x] 7. Green: web New job (`api.ts`, `use-new-job.ts`, `MorePart.tsx`), Help in both `en.ts`
- [ ] 8. `pnpm verify` green with the phone bundle in its limit, retro done, PR ready
