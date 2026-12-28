# Full page backgrounds

Edan, Dec 28, on a real iPhone: "The background on the iOS is like cutting half of the screen. Can't we do it a real background on
the whole page or something like that? Also on the web, not on just on the title or like today". He approved the pictures the same
day: "Yes, on every main page" (`design/v4/backgrounds/full-page`).

Replaces from `2026-12-25-2235-backgrounds-dark-mode` and `2026-12-26-1800-more-backgrounds`: only Today has the picture, it stands by the
title, and it moves the first card down when there is no room by the words. Look only: no API, table or permission change.

## Decided

- The background fills the page and stays; the page moves over it. The drawing stands at the bottom, as wide as the page
- Every page of the web's shell, and the phone's four tabs. A phone page under a tab stays plain, as it is now
- Cards let 8% of it through (`bg/card`). At 92% every word on a card passes AA over every color of every drawing (a test holds it)
- Words that stand on the page itself, below the title, get a small card behind them: they would cross the drawing
- The phone's title moves up with the list on every background. Then a small bar has the page's name and its button
- The mascot shows on Today only, as before. Elsewhere the scene is without him, so there are never two
- The other pages show the day as Today last told it (green pins, lit rooms)
- Sky, Sand and Sage color the whole page. Clean stays as it is
- Import shows on Jobs in a phone's window too, beside the title. Edan looked for it there the same day (it was hidden under 600 px)

## Build

- `bg/card` in `@jovi/tokens`: `bg/surface`, 92% of it on a background with a drawing
- `sceneGrounds` in `@jovi/tokens`: the color under a drawing, down to the screen's end
- Web: one `PageBackground` in the shell. `BehindTitle` and `picture-room` go away on both apps. The drawing loads after the first paint
- Phone: `TabPage` takes `background`, and `TabScreen` gives it
