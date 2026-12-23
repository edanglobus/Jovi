# Shape: New job price reads commas right (B492)

The phone's New job form drops every comma, so "12,50" is saved as a $1,250.00 quoted price. Web
had the same fault, fixed in #734 with `centsOfText` in `@jovi/shared`. The phone kept its own copy.

## Change

`apps/mobile/src/features/new-job/form.ts`: delete `priceCents` and use `centsOfText` in
`formProblems` and `toCreateBody`. It has the same answers: cents, null for blank, undefined for
not money. No new words, screen, API or database change: a refused price shows today's
"Enter an amount like 150 or 150.50." and nothing is sent.

Also refused from now on, as on web: a space inside ("1 250"), and a "$" alone, twice or after the
amount. Before, these were read as if the space or "$" was not there.

A saved draft keeps the price as typed, so an old draft with "12,50" is checked by the new rule.

## Other phone money fields (checked)

| Field                  | How it reads money                                                         | Change |
| ---------------------- | -------------------------------------------------------------------------- | ------ |
| Close job, amount      | Own number pad: digits, one dot, delete. No comma can be typed             | None   |
| Close job, part price  | `priceCents` in `tech-job/close-form.ts` refuses every comma ("12,50" too) | None   |
| Edit job, settle up    | No typed amount                                                            | None   |
| Estimates, job types   | No phone screen yet (B485 builds estimates on the shared form)             | None   |
