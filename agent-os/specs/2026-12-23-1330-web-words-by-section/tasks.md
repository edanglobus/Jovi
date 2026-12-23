# Tasks: the web's words load with the section that uses them

Status: approved
Spec approved by: autopilot run 8585574d on 2026-12-23, as a derived item (backlog B518, the budget of
B484). No product or screen change. Not seen by Edan yet

- [x] 1. Measure, try the designs, save the spec
- [x] 2. Failing tests (red): `words-where-used.test.ts`, `words-build.test.ts` (one build for the whole
      file, kept in memory with `write: false`)
- [x] 3. `apps/web/scripts/words-where-used.ts`, wired in `vite.config.ts`
- [x] 4. `node scripts/web-bundle.mjs apps/web/dist`: about 329,500 bytes. Write the number in the PR
- [x] 5. Look at the built app (`vite preview`) in Chrome: log in, Today, Jobs with its panel, a job from
      Team and Customers, New job, setup. No key shows in place of words
- [x] 6. Docs: `apps/web/AGENTS.md` (words load where they are named, what the build refuses),
      `global/constants-and-text.md` (one line), the comment on top of `en.ts`
- [x] 7. `pnpm verify` green, retro done, PR ready
