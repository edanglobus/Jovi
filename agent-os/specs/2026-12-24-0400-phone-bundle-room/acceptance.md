# Acceptance: phone bundle room (B575)

Source: backlog row B575.

- [x] Given Uniwind's phone code, when it asks for `culori`, then it gets our small file with every function it imports; any other package gets culori's own
- [x] Given colors in every CSS way of writing, when our small file and the whole of culori read, write and mix them, then the answers are the same
- [x] Given zod's own doors, when they ask for `compile` and `from-json-schema`, then the phone gets nothing; another package's file of that name still comes
- [x] Given the code of the phone, `@jovi/ui` and `@jovi/shared`, when it is scanned, then nothing uses `z.compile` or `z.fromJSONSchema`
- [x] Given the frames left out of the moving mascot, then the app plays the earlier one that looks the same in their place, for the same time
- [x] Given the mascot's pictures, when they are read, then the poses stay under 205 KB (was 240) and the moving ones under 315 KB (was 370)
- [x] By hand: old and new pictures side by side in 3x look the same
- [x] By hand: a bundle made by the phone's Metro runs, zod checks and Uniwind's colors answer right
- [ ] By hand, after merge: a glance at Welcome and a closed job on a real phone

Changed test: `mascot-cheer.test.ts` knew the frames by their old numbers (30 in a row). It now lists 27 pictures and also
checks the same length, and `brand-mascot.test.mjs` checks each step against the source's frames.

## Permissions

None: no route, table or role is touched.

## Out of scope

Raising or lowering the cap, and what `shape.md` lists under "Not now".
