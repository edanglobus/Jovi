# Shape: app speed, part 2

The rest of `../2026-12-26-1745-app-speed` ("Left for later"), after dark mode and job types were merged.
Edan, 2026-12-26: "see how you can make the app performance better in rendering and in general" and
"also measured button clicks and response time for things?"

No contract, route, screen or database change.

## Behaviour

1. **Pressed look**: `PressArea` in `@jovi/ui` is a `Pressable` that dims to 60% while a finger is on it. The
   rows, chips and choices of the sheets and lists that showed nothing use it, and so do Checkbox,
   Segmented, PictureChoices, DateStepper, the country button, the Back of a tab page and the red button of a
   dialog. The dark area behind a sheet stays as it is: the sheet closes at once
2. **It stays so**: `scripts/press-look.test.mjs` fails for a `Pressable` that draws something and shows no press
3. **Typing in Jobs**: each letter drew every loaded row again. The groups are now made once per answer
   (`hooks/use-job-groups.ts`) and `JobGroup` is a `memo` with the same handlers at each draw
4. **Date formats**: phone features take `dateTimeFormat` of `@jovi/shared` in place of a new `Intl` for
   each row. The words don't change

## Left for later

- On my way and Arrived wait for the GPS, up to 5 s. The location can't be added after the move: a saved
  status change can't be edited (`jobs.job_events` is append-only). Using a recent reading needs Edan's yes
- Real tap times on an iPhone
