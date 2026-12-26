# Tasks: phone job types, edit, add, stop (B582)

Status: approved
Spec approved by: Edan on 2026-12-22, derived by autopilot from his approval of the parent spec
(`../2026-12-22-2340-setup-and-business-settings`; its web rules are B475, its phone part names B582)

- [x] 1. Save spec documentation
- [x] 2. Red: tests from `acceptance.md`: shared `job-type-rules.test.ts` and `job-type-save.test.ts`
      (the web's tests of these move along), phone `job-types.test.ts` and a sheet test. B299's lines on
      the share-only sheet, "Save share" and its outcome texts are rewritten to the new lines
- [x] 3. Green: move the checks and the save to `@jovi/shared` with codes; the web maps codes to its
      texts; Settings and setup stay green
- [x] 4. Green: `mayHaveWorked` in the save
- [x] 5. Green: phone rules in `business-settings/job-types.ts`, the hook, the sheet
      (`JobTypeShareSheet` becomes `JobTypeSheet`), Add job type, the stop dialog, texts
- [x] 6. Green: read again the list, New job's types and Get started; the permission lines
- [ ] 7. Bundle under the fixed limit of 5,930,000 bytes, `pnpm verify`, reviewers, retro, PR ready
