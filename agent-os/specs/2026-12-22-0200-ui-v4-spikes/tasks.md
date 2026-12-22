# Tasks: UI v4 spikes and baselines (B337)

Status: approved
Spec approved by: Edan (UI shift v4 spec, derived by autopilot) on 2026-12-22

- [x] 1. Save spec documentation (no contract change, no table)
- [x] 2. Red: `scripts/perf/*.test.mjs` for bundle size, LCP summary, run settings, request
      blocking, baseline shape, compare, spike report shape (the PR file list is a
      review-time check by the `spec-verifier`, not a test)
- [x] 3. Green: `scripts/perf/` (bundle, lcp, compare, run), root scripts `perf:web` and
      `perf:compare`, Playwright 1.66.0 borrowed from `packages/ui` (no lockfile change), `scripts/perf/*.test.mjs` in
      `test:scripts`, `scripts/perf/out/` in `.gitignore`
- [x] 4. Run `pnpm perf:web --save`: `baseline.json` (phone values `null`, `how: "manual"`) and
      `visuals/before/` screenshots
- [x] 5. Spikes in a throwaway copy in `/tmp`: Uniwind, `theme.css`, sheet pick, Inter embed;
      write `spike-report.md`
- [x] 6. Docs: `scripts/perf/README.md` (phone manual steps), `scripts/perf/` in
      `global/folder-structure.md`
- [ ] 7. `pnpm verify` green, reviews, retro, PR ready (Edan approves the spike report)
