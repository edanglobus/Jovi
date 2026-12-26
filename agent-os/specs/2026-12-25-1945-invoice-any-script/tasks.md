# Tasks: the invoice PDF writes names in any main script (B453)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-25. Source: product spec F16, "a PDF invoice in
the business's name", and backlog row B453

- [x] 1. Spec, with a throwaway render that was looked at
- [x] 2. Red (`test-writer`): `pdf.test.ts`. The test "a name in Hebrew, Arabic or Chinese or an emoji ... is '?'" is
      replaced, as its rule changed; keep its emoji part. For "the same bytes as before" keep a hash of the unpacked
      page and font streams of one Latin PDF made before the change: packed bytes can differ by Node version
- [x] 3. Fonts and licenses into `fonts/`, byte copies; `bidi-js` and `linebreak` in `apps/api/package.json`
- [x] 4. Green: `any-script.ts` (order, wrap, runs, draw), used by `height` and `text` in `pdfkit.ts`; lazy fonts
- [x] 5. Comments in `pdfkit.ts` and `tsup.config.ts` that name only Inter
- [x] 6. Build the bundle, start it, look at a rendered page
- [x] 7. `pnpm verify` green, reviews (code, spec, security), retro, PR ready
