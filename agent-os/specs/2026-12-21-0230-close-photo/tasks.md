# Tasks: Close photo (B67)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-21

Every line traces to product spec F4 (close has a photo), F15 (photos offline, sent later), 8
(`job-media`, shrunk ~200 KB) and the approved design 251:8834, 251:8904, 251:8965. Choices in
`shape.md` "Decisions" are small and reversible.

- [x] 1. Save spec documentation
- [x] 2. Write failing tests from `acceptance.md` (red): `close-photo.test.ts`,
      `photo-picker.test.ts`, `save-photo` split, `pendingPhoto` and the close order in
      `photo-outbox.test.ts` / `close-outbox.test.ts`
- [x] 3. `features/photos`: `PhotoPicker` port, fake, expo adapter (`npx expo install
expo-image-picker`, `app.json` plugin permission text), door exports
- [x] 4. `tech-job`: `close-photo.ts`, `keepPhoto` / `queuePhoto`, `pendingPhoto`
- [x] 5. Hooks: `use-close-photo.ts`; `use-close-job.ts` queues the photo and awaits one round
- [x] 6. Screen: `ClosePhoto`, `PhotoSheet`, `PhotoFull` on step 3; `close.photo.*` and
      `errors.photo_no_permission` in `i18n/en.ts`; door comment updated (B67 now calls
      `useSavePhoto` pieces)
- [ ] 7. Check on a device: camera, photo list, permission refused, offline close then online
- [ ] 8. `pnpm verify` green, retro done, PR ready
