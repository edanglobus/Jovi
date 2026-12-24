# Phone bundle room [B575]

Backlog: B575: make room in the phone bundle (about 15 KB is left under the 5.6 MB cap after B352 and B506), so the next screens fit without raising the cap.
The app looks and works the same. No API route, table or permission changes.

## Measured (2026-12-24, on e29339cc, same machine and flags as CI)

| Bytes  | iOS before | iOS after | Android before | Android after |
| ------ | ---------- | --------- | -------------- | ------------- |
| JS     | 4,904,600  | 4,775,444 | 4,908,832      | 4,779,744     |
| Assets | 637,201    | 548,928   | 636,815        | 548,542       |
| All    | 5,541,801  | 5,324,372 | 5,545,647      | 5,328,286     |

Saved: 217,429 on iOS, 217,361 on Android. Left under the cap: about 275 KB and 271 KB.

## The cuts

| Cut                                                | Saved  | Why nobody sees it                                          |
| -------------------------------------------------- | ------ | ----------------------------------------------------------- |
| culori: Uniwind gets only the CSS colors           | 76,000 | same answer for each CSS way to write a color (tested)      |
| zod: no `compile`, no `fromJSONSchema`             | 53,000 | nothing calls them                                          |
| Moving mascot: 3 of 30 frames show an earlier one  | 45,000 | the app plays the earlier frame in its place, so same movie |
| Mascot poses: saved by `cwebp`, not by the browser | 39,000 | same size in px, soft shadow kept exact                     |
| `app-mark` as lossless WebP                        | 4,000  | the same pixels                                             |

## Autopilot defaults

- **250 KB was the aim, 217 KB is what came out safely.** Fewer steps in the soft edge would save 40 KB more on the moving
  mascot and 26 KB on the poses, but it shows rings in his shadow (looked at in 3x). So the edge stays exact
- **The cap stays 5,600,000**: less than 300 KB is free
- The poses are drawn again from the source pictures. The frames are saved a second time, as their source is a saved WebP:
  no difference seen beside the old ones in 3x
- `cwebp` is needed only by hand, to draw the pictures again. No new package

## Not now

- Login code (`@supabase/auth-js`, 179 KB), `expo-router` (401 KB), Expo's streams (69 KB): no safe way to cut a part
- Fonts are not in this number: the build embeds them. PR 872 takes Inter off the iPhone, which makes the installed app
  smaller, not this export
