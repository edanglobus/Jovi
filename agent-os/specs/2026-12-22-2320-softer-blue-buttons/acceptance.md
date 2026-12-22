# Acceptance: softer blue buttons

Each line becomes one test with the same words.

- [x] Given `accentFillInk` on `accentFill`, then the contrast meets WCAG AA for text (4.5:1)
- [x] Given the web's old accent Button, when it renders, then it uses the soft blue fill and its deep blue text
- [x] Given the setup pages' button, when it renders, then it uses the soft blue fill and its deep blue text
- [x] Given the phone's LegacyButton accent, when it renders, then it has the soft blue fill and its deep blue text, and tinted is white, so the two never look alike

## Out of scope

- A test for the crash screen: it uses the same two colors, and its look is checked by eye
- The v4 `Button` on web and phone, links, selected rows, charts and status colors
