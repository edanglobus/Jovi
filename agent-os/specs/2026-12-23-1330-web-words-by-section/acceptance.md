# Acceptance: the web's words load with the section that uses them

Each line becomes one test with the same words. Tests are written before code.

## Which words a file gets (`apps/web/scripts/words-where-used.test.ts`)

- [x] Given a file that names whole keys in quotes, when its words are looked up, then it gets those words and no other
- [x] Given a file with a key built from a start (`` `jobs.status.${status}` ``), then it gets every word with that start
- [x] Given a file with a text that only looks like a key (`"team.manage"`, `"jobs"`), then it gets no word for it
- [x] Given a word with plural forms and a word that is `PRODUCT_NAME`, when the build places them, then they read the same as in `en.ts`
- [x] Given words `en.ts` takes from another list (`...statusTexts`), when the build places them, then they load with the file that names them too

## The build fails, not the screen (same file, small made-up apps)

- [x] Given a word in `en.ts` that no file names, when the web is built, then the build fails and names the key
- [x] Given a `t()` whose key starts with `${`, when the web is built, then the build fails and names the file
- [x] Given a template outside `t()` that starts with `${` and fits a key of `en.ts`, when the web is built, then the build fails and names the file; one that fits no key passes
- [x] Given a first load with as many words as the limit, when the web is built, then it passes; one more fails with the count, the limit and the count per section

## The real build (`apps/web/src/i18n/words-build.test.ts`)

- [x] Given the web build, then every word of `en.ts` is in it exactly once
- [x] Given the web build, then each file, with the files it always loads and the first load, holds every word it names
- [x] Given the web build, then the first load holds no word only a section uses (`money.title`, `estimates.title`), and the words of log in and the sidebar are in it
- [x] Given the New job form's own file and the page files of Team and Customers, then the words of New job and of the job panel are there with them

## As before (covered by tests of today)

- A wrong key fails typecheck, and `t("app.name")` answers the English text (`src/i18n/index.test.ts`)
- The first load is at most 350,000 bytes (`scripts/web-bundle.mjs` in CI)

## Permissions

- No change: words are not secret and no data is read. No new test

## Out of scope

- Any change in `src/features/` but the tab title's `app.name`, moving or renaming keys, splitting `en.ts` into files
- A second language, the phone app's words
- Making the rest of the first load smaller, changing the budget
