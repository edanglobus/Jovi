# Shape: make the phone app 100 KB smaller [B715]

Backlog row B715: about 13 KB was left under the fixed limit of 5,960,000 bytes, so the next phone
screen would not fit. Three cuts in how the app is built. The app looks and works the same: no
feature, picture, dependency or line of app code changes.

## Measured (2026-12-26, CI's flags, JS bundle plus assets, bytes)

|                                      | iOS       | Android   |
| ------------------------------------ | --------- | --------- |
| Before (3040cadc)                    | 5,942,556 | 5,946,534 |
| 1. Small doors                       | 5,885,904 | 5,889,742 |
| 2. and no JSON Schema writer         | 5,853,236 | 5,856,914 |
| 3. and no SVG text reader or filters | 5,826,680 | 5,830,686 |
| Saved                                | 115,876   | 115,848   |

## What fills it (iOS, before)

Per file from the source map of the Hermes bundle: bytes of code plus about 48 for each function.

| Part                  | KB    | Verdict                                                       |
| --------------------- | ----- | ------------------------------------------------------------- |
| our screens and words | 1,193 | needed                                                        |
| pictures              | 830   | 568 is the moving mascot; already as small as its look allows |
| react-native          | 702   | needed                                                        |
| expo-router           | 604   | loaded whole by its own door                                  |
| `@jovi/shared`        | 349   | **75 was its door alone: cut 1**                              |
| zod                   | 264   | **33 writes JSON Schema: cut 2**                              |
| auth-js               | 218   | login code: see Not now                                       |
| `@jovi/ui`            | 147   | 67 is the styles Uniwind makes                                |
| react-native-svg      | 140   | **27 is never drawn: cut 3**                                  |
| expo                  | 133   | 86 is its streams, Expo adds them itself                      |

Icons are already one file each. There are no fonts, tests, stories, languages or double packages in it.

## The cuts

1. **Small doors** (`apps/mobile/smaller-code.js`, was `without-api-docs.js`). Expo turns every name in
   `export { a, b } from "./file"` into a getter function of its own. Our doors pass on about 1,000 names, so
   they become one loop with one getter. Names, order of loading and circles stay as they are. Only for
   `index.ts` files of the app, `@jovi/shared` and `@jovi/ui` that have nothing else in them
2. **zod's JSON Schema writer** (`metro.config.js`), as B575 did for two other parts of zod. Only `openapi.yaml` needs it
3. **react-native-svg's reader of SVG texts and its filters** (`metro.config.js`). We draw `Svg` and `Path`, and
   Lucide draws plain shapes

## The limit

`maxBytes` goes from 5,960,000 to 5,930,000. About 99 KB is free on Android, the bigger one: room for the
next screens. The rest of the win is kept. `old-kit.test.ts` and `kept.test.ts` hold the number too.

## Checked on the real bundle

`@jovi/shared` was run out of the exported bundle before and after: the same 742 names of the same kinds, and
the same answers from its route schemas (729 checks). `expo export --dev` builds too.

## Not now

- auth-js without passkeys and admin calls: about 35 KB, but it is login code
- Expo's streams (86 KB): a missing global could break a fetch
- Metro's `liveBindings: false`: no getters at all, but files that load each other in a circle can break
- The mascot's see-through part (356 KB): saved again at the highest effort, the same pixels are not smaller
