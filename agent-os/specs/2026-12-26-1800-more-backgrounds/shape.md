# Shape: more backgrounds

Edan on 2026-12-26: "make uniquer ones and make sure they fit good the web and mobile". Six drawings; Edan picked all six the same day.
Builds on `2026-12-25-2235-backgrounds-dark-mode`, whose rules all stay: only Today has the picture, the first card doesn't move, words are
never over a drawing, one mascot per screen, decoration for screen readers, nothing moves. **No API, table or permission change.**

| Id         | Name            | Light                                | Dark                       | Changes with the day          |
| ---------- | --------------- | ------------------------------------ | -------------------------- | ----------------------------- |
| `road`     | The S road      | Hills, a van on an S shaped road     | Night hills                | Pins turn green as jobs close |
| `workshop` | The workshop    | Tool wall, the mascot has a wrench   | One lamp over him          | No                            |
| `town`     | Tool town       | A city where the buildings are tools | Windows lit                | No                            |
| `lights`   | Lights on       | A house cut open                     | The same at night          | Rooms light up as jobs close  |
| `kites`    | Kites and stars | Tool kites                           | The tools as star pictures | No                            |
| `close`    | {name} up close | The mascot looks down at the page    | The same on deep blue      | No                            |

## Rules (pure, in `@jovi/shared`, both apps)

- `dayShare({ toDo, closed })`: closed / (toDo + closed), 0 when unknown or with no jobs. A canceled job counts as closed, as on the street
- Road: green pins = `floor(share * 3)`, at least 1 when a job is closed. All 3 only when nothing is left
- House: two rooms are always lit; the others = `floor(share * the rest)`, at least 1 when a job is closed. All only when nothing is left
- The mascot shows in `workshop` and `close` only, and never beside another one: then `workshop` keeps its tools, `close` keeps its rays
- Not enough room beside the words for the main part (`sceneNeeds`): only the sky, as on the street
- Web, very wide: the drawing moves to before New job (500 px free when the page has them) and its end fades out. The street does the same

## Build

- Colors: six new blocks in `@jovi/tokens`, light and dark (page, selected, hover, line, top, surface). Text and status colors don't change
- Drawings are SVG behind `features/brand`. The web gets one wide drawing, the phone its own narrow one: never one stretched to both
- The street's code gave its measuring to `BehindTitle` (web) and `pictureRoom` (both apps). The drawings are strings made by `drawScene` in
  `@jovi/tokens`, so both apps draw the same one. A new background is colors, a name and a file in `packages/tokens/src/scenes`
- The phone draws with `react-native-svg` (already in the app); no new package. Watch the app's size limit and the web's first load
- Built on PR 1005 (phone backgrounds), so it merges after it

## Size

- Phone: 6,053,406 bytes on iOS with this on top of PR 1005, of which about 80 KB is this. `bundle-limit.json` goes from 6,000,000 to
  6,150,000, the documented way
- Web's first load: 343,249 of 350,000 bytes, 7 KB more. If the room is needed: load `drawScene` only for who picked a scene
