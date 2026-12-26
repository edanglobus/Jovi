# Shape: a closed job opens on the iPhone

Edan, 2026-12-26 (TestFlight build 2): tapping a closed job shows "Something went wrong".

Past job sorts its timeline with `Array.prototype.toSorted`. Hermes, the phone's JS engine, does not
have it, so the page threw while drawing and the app's crash page showed. Node has it, so the tests
passed. Every closed job was hit, on iPhone and Android, since B316.

Checked in the engine React Native 0.88.2 ships (260318099.0.5, the iOS and Android release files):
every built-in name Node has was looked up in it. `toSorted` is the only method of an array that is missing (so is the newer `Array.fromAsync`);
`toReversed`, `toSpliced`, `with` and `findLast` are there. In the app's whole iOS bundle, packages
too, this was the only call to a missing method.

## Decisions

- **Copy, then `sort()`**, no polyfill: one place needs it
- **Two checks**, as for `Intl` (2026-12-22-2345-phone-intl): the phone's tests run without
  `toSorted`, and the scan of the phone app, `packages/ui` and `packages/shared` refuses it
- The API is not touched
