# Acceptance: make the phone app 100 KB smaller (B715)

Source: backlog row B715.

## Cuts (`scripts/phone-size-cuts.test.mjs`)

- [x] Given every door of the app, `@jovi/shared` and `@jovi/ui` that only passes on names, when it is built, then it has one loop and no getter per name, and gives each name from its own file
- [x] Given files that load each other in a circle, when a door loads them, then they load in the door's order and a later file already reads an earlier one through the door
- [x] Given a door with code of its own, a name it changes or a star, or a file that is no door, when it is built, then it stays as it was
- [x] Given zod's files, when they ask for its JSON Schema writer, then the phone gets nothing
- [x] Given zod without the parts the phone leaves out, when schemas check values, then answers and messages are the same as with all of zod
- [x] Given react-native-svg's files, when they ask for the reader of SVG texts or a filter, then the phone gets nothing, and the plain parts still come
- [x] Given the phone's code and every Lucide icon, when they are scanned, then none uses a part that is left out

## Limit (`old-kit.test.ts`, `kept.test.ts`)

- [x] Given `bundle-limit.json`, then `maxBytes` is 5,930,000

## By hand

- [x] Given an export with CI's flags, when measured, then each platform is at least 100,000 bytes smaller
- [ ] Given the next development build on an iPhone and an Android phone, when Today, Jobs, Money and Me open, then icons and forms look and work as before (needs a phone, after merge)

## Permissions

None: no route, table or role is touched.
