# Follow percent label (B301)

Source: B298 (#509, Edan's decision on #485): with no job percent, close follows job type >
tech > business default. The phone Owner job Tech share row still says `35% · business default`
(`ownerJob.shareDefault` in `apps/mobile/src/i18n/en.ts`, used by `techShareLine` in
`features/owner-job/owner-job.ts`), which is wrong when the percent comes from the job type or
the tech. B298 acceptance "Out of scope" names this follow-up.

Design: phone S.4 `owner-job-given-back-default` (Figma 208:8468) draws only the job percent
row, `40% · this job only`; the follow row is not drawn. Web B296 Tech share row (Figma
222:12213) says "No source label". The S.5 sheet's first choice is **Business default**.

## Scope

- Change the follow row copy only: `{percent}% · default`. `· this job only` stays
- Tests that pin the old words move to the new ones

## Decisions

- **`{percent}% · default` (small, reversible)**: true for every source (job type, tech or
  business default), keeps the row's two-part shape from the design, and still reads as "the
  first choice in the sheet, not a custom one". The preview API (`followPercent`) does not say
  the source and no design shows one, so no source name and no new UI. Undo: one i18n string

## Out of scope

- The sheet's "Business default" choice label and its `35% for Dani` detail: design wording
  (S.5); renaming it is a product call for Edan
- Naming the source (job type / tech) in the row: needs an API field and a design
