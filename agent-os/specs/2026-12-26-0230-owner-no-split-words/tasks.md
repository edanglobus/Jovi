# Tasks: screens say an owner has no split (B690)

Status: approved
Spec approved by: autopilot default (words that follow Edan's B641 choice, small and reversible; Edan can change) on 2026-12-26

- [x] 1. Save spec documentation
- [x] 2. Red: web jobs, team, settings; phone insights. Three tests say the old words and change with the spec:
      `team.test.ts` ("—" for who manages), `tech-share.dom.test.tsx` and `shared-rules.dom.test.tsx` ("jobs the owner does")
- [x] 3. Green: web Team (`team.ts`) and Settings (`tech-share.ts`), with their words in `en.ts`
- [x] 4. Green: web job's share (`share.ts`, `use-job-share.ts`, `ShareCards.tsx`, `api.ts`)
- [x] 5. Green: phone Insights of one tech (`insights.ts`, `use-owner-month.ts`, `screens/TechScreen.tsx`)
- [ ] 6. Last, once #946 is merged and merged in here: red, then green, web Insights of one tech (`owner.ts`,
      `use-tech-facts.ts`, `pages/tech-page.tsx`)
- [ ] 7. `pnpm verify` green, retro done, PR ready
