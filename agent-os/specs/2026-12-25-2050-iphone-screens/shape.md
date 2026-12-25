# Shape: what Edan's iPhone showed (B640)

Edan sent six iPhone screenshots on 2026-12-25 and confirmed the list. The money of an owner's own job is B641.

## The causes

- **Today, the time zone and the techs did not load.** The phone ran newer code than dev. `getBoard` got a new answer
  field, `unpaid`; the older API leaves it out, so the client refused the whole answer. The contract said "adding an
  answer field is fine", which is true for old apps but not for a new app on an older API. `getBoard.reads` now takes
  an answer without it
- **Bax too big over Get started, the Welcome picture cut off.** React Native gives a picture from `require()` its own
  height (600, 1000). With a width and an `aspectRatio` that height still wins, so the picture was cropped or its box
  grew past the screen (461 wide on a 402 screen, checked with Yoga). The browser has no such height, so Storybook was right.
  Rule: a picture sizes both ways, from a box that has the shape
- **Bax dances blurred.** Frames of 360 px on a place of 240 pt, 720 px on an iPhone. Frames are now 560, the size of the clips.
  His two pictures grow from 0.3 to 0.6 MB; a lower `alpha_q` saves half but draws rings in his shadow
- **New job is hard to scroll.** On an iPhone, react-native-screens gives the page of a `formSheet` no height, then
  stretches the ScrollView over the whole sheet, so the footer covers the last rows (read in its source, not seen on a
  phone). Full sheets are now a `modal`, which looks the same without the grabber; each has Close or Cancel. Also: The keyboard and the button take more than half of the sheet, and dragging kept the
  keyboard open. A drag now closes it. The title scrolled under the sheet's handle; it stays in place
- `StateCard` still drew the v3 button

## Hints, not errors

They show under the field in both apps and never stop a send that the API takes.

- Phone: ten digits or more that are no phone number
- Address: nothing before the first comma has a digit, once the field is left or a suggestion was picked

## Out of scope

The native switch looks wide: that is iOS's own. The blue gear is Expo Go's.
