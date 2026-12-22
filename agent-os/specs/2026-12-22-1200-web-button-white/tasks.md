# Tasks: web Button in the white Apple style (B364)

Status: approved
Spec approved by: Edan on 2026-12-22, through the merged design (PR #644) and the UI shift v4 spec
and ADR 0022. Each acceptance line names its source (written down by autopilot)

- [x] 1. Save spec documentation (no contract change, no table)
- [ ] 2. Write failing tests for every acceptance line (red); update the old dark-button lines in
      `Button.test.tsx` and `shell-v4.dom.test.tsx`
- [ ] 3. Token `bg/brand-subtle` and its contrast pair, then `pnpm --filter @jovi/tokens tokens`
- [ ] 4. Shadows and press spring in `src/web/layer.ts`; restyle `Button.tsx` (green), refactor
- [ ] 5. Update `Button.stories.tsx`; make the 11 baselines again and look at each
- [ ] 6. `packages/ui/AGENTS.md`: what each variant looks like
- [ ] 7. `pnpm verify` green, retro done, before and after pictures in the PR
