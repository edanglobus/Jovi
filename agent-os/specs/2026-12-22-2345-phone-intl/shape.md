# Shape: the phone app starts on a real iPhone (Intl on Hermes)

Edan, 2026-12-22: the app loads in Expo Go on an iPhone and crashes at start:
`TypeError: undefined cannot be used as a constructor`, `new Intl.PluralRules` in the translator.

Hermes, the phone's JS engine, has only three `Intl` services: `DateTimeFormat`, `NumberFormat` and
`Collator` (checked in the source of the version React Native 0.88.2 ships). On iOS `NumberFormat`
also lacks `formatToParts`, `signDisplay` and compact notation. Node has them all, so the tests passed.
A real build would crash the same way.

## Decisions

- **Own plural rules** for the languages we plan (English, Hebrew) instead of a polyfill: a few lines,
  no new package, the same on phone and web. A language without a rule throws when the translator is made
- **`textDirection`** reads the language from the tag, without `Intl.Locale`
- **The day of a time** in Notifications, canceled jobs and owner jobs uses `businessClock`, not the
  `en-CA` date shape, which is locale data and can differ by phone
- **The zone's short name** is cut from `format()`: Hermes on iOS splits "GMT+2" into wrong parts
- **Two checks**, both in the phone's tests (required `quality` job): the tests run with only what
  Hermes has in `Intl`, and a scan of the phone app, `packages/ui` and `packages/shared` finds
  anything else, also in screens, which vitest can't load
