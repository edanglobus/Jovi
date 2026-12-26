# Shape: cut the phone app size [B515]

Backlog row B515, from #775: the phone's JS is 9.6% over its size before v4 (B349), our limit is
10%, and CI compares only with the PR's base, so small steps add up unseen. Two safe cuts, and one
fixed limit in the repo that CI checks. The app looks and works the same.

## What we measured (2026-12-23, commit 7741b87b)

`expo export --clear --source-maps`, bytes, JS bundle plus assets as `scripts/phone-bundle.mjs` counts:

|                     | iOS       | Android   |
| ------------------- | --------- | --------- |
| Now                 | 5,589,510 | 5,593,096 |
| of it JS            | 5,097,032 | 5,101,004 |
| of it assets        | 492,478   | 492,092   |
| After both cuts     | 5,203,815 | 5,207,789 |
| Saved               | 385,695   | 385,307   |
| JS before v4 (#688) | 4,650,256 | 4,654,216 |

JS over its size before v4: 9.6% now, 5.2% after.

The built branch exports 5,203,715 (iOS) and 5,207,821 (Android): 385,795 and 385,275 saved.
Merged with #787 it is 5,228,623 and 5,232,633. CI built the same merge with the same bundle hashes,
so the size does not depend on the machine. About 167 KB is left under the limit.

**Why "the same commit is 1 MB bigger on another machine" (#698)**: it was the command, not the
machine. Without `--source-maps`, Hermes keeps debug info inside the bundle (6,266,316 bytes of JS
on iOS); with it, the debug info goes to the map file (5,097,032). The same tree in another folder
gives the same size to the byte, so a fixed number can work. CI's first run proved it between
machines too.

## What is in the JS (iOS, minified, 3,987 KB before Hermes)

| Part                                      | KB  | Verdict                                           |
| ----------------------------------------- | --- | ------------------------------------------------- |
| react-native                              | 609 | needed                                            |
| our screens and words (`apps/mobile/src`) | 599 | needed; `en.ts` is 64                             |
| zod                                       | 506 | **275 is 64 language files, we use English: cut** |
| expo-router                               | 492 | loaded whole by its own door, no safe way to cut  |
| `@jovi/shared`                            | 309 | contract 211: one list of all routes, see Not now |
| supabase-js                               | 250 | only login (125) is used, see Not now             |
| culori (colors, by Uniwind)               | 110 | see Not now                                       |
| react-native-svg                          | 109 | needed by the icons                               |
| expo                                      | 93  | 63 is its streams polyfill, Expo always adds it   |
| `@jovi/ui`                                | 81  | needed                                            |
| lucide icons                              | 23  | already one file per icon                         |

Fonts are embedded by the build, not in this export. No test, fake, Storybook or dev-client code
is in it. Trade packs are 3 KB. Largest asset: `app-today.png`, 448,681 of 492,478 bytes.

## The cuts

| Cut                                              | iOS     | Android        |
| ------------------------------------------------ | ------- | -------------- |
| 1. zod's language list: only English             | 203,000 | about the same |
| 2. `app-today.png` as lossless WebP, same pixels | 182,791 | 182,791        |

Measured together: 385,695 on iOS and 385,307 on Android (Hermes shares some text, so the parts do not add up to the byte).

1. **zod**: `resolveRequest` in `apps/mobile/metro.config.js` answers `../locales/index.js`, asked
   from inside zod, with zod's own `en.js`. zod loads English by a separate import, so its messages
   stay. Only `z.locales` changes, and none of our code uses it. It wraps the resolver Uniwind
   sets, so every other import goes there as before. Only the phone's Metro changes
2. **Picture**: `apps/mobile/assets/app-today.webp`, made lossless with exact alpha (265,890
   bytes; every pixel compared, equal). One line in `features/auth/components/pictures.ts`. iOS
   reads it with `UIImage`, which knows WebP since iOS 14; Android has WebP built in

## The fixed limit

`apps/mobile/bundle-limit.json`: `{ "maxBytes": 5400000 }`. One number for both platforms. 5,600,000 since B543 (the moving mascot, 0.36 MB), 5,880,000 since B640 (the same mascot in sharp frames, 0.28 MB), 5,960,000 since B563 (invoices on the phone, 0.05 MB), 5,930,000 since B715, 6,000,000 since phones of any country (the list, and room for the pilot screens).

- **Why 5.4 MB**: JS before v4 plus 10% (5,115,282) plus the assets after the cut (309,687) is
  5,424,969. So it is the limit we had, rounded down. About 192 KB (3.7%) is free for the next screens
- **Over the limit fails**, and a `Bundle-size:` line alone does not let it through: else the next
  PR would fail for it. The error says to cut, or raise `maxBytes` and add the line
- **Raising `maxBytes` needs `Bundle-size: <reason>`** in the PR body. Lowering it does not
- **Base already over** (two PRs that each fitted): a PR that is not bigger than its base gets a
  warning, not a failure. It did not cause it
- **The 10% check against the base stays** as it is, with the same line to let a jump through
- Both exports get `--source-maps`, so the numbers are what a phone gets

The script gets the base's limit as a third argument. The workflow copies the file from the base
checkout before its install. No file there (this PR) means nothing to compare.

## Not now

- **supabase-js -> only its auth part**: about 226 KB (measured with the unused parts empty). It
  is login code: a wrong storage key signs everyone out. Needs its own row
- **culori -> only CSS colors**: 76 KB, but needs imports of culori's inner files. A Uniwind update could break it
- **Expo's tree shaking flags**: 180 KB on iOS without the cuts, but Expo calls them unstable
- **Routes the phone never calls**: they hang on one `apiRoutes` list in `packages/shared`, and other
  open PRs change that folder

## Hands off

Other open PRs change `features/auth` screens, `features/help`, `src/i18n`,
`packages/shared/src/index.ts` and `packages/ui/src/icons`. We touch one line in
`features/auth/components/pictures.ts` only. No new dependency.
