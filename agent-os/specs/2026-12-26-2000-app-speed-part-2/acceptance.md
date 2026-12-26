# Acceptance: app speed, part 2

Each line becomes one test with the same words. Tests are written before code.

## A press can be seen

- [x] Given a finger on a press area, then it dims until the finger lifts, and a tap still runs onPress once
- [x] Given a press area that is off, when a finger is on it, then it does not dim
- [x] Given a finger on Checkbox, Segmented, PictureChoices, a DateStepper arrow or TabPage back, then it dims until the finger lifts
- [x] Given the phone's code, when a Pressable draws something, then it changes while pressed; else use PressArea of @jovi/ui

## Typing in Jobs

- [x] Given an owner's or a tech's own list, when a letter is typed, then each card gets the very same jobs and handlers, so none is drawn again
- [x] Given a letter was typed, when the new answer comes, then the cards get its jobs

## Date formats

- [x] No change to see: every test of the dates in these features passes unchanged

## Permissions

- [x] No new route or permission. A refused list still shows no jobs (tests of `jobs-kept-rows` unchanged)
