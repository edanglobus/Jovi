# Tasks: Photo shrink before upload (B171)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [ ] 1. Save spec documentation
- [ ] 2. Write failing tests (red): `features/photos` (`photo-size`, `jpeg-clean`,
      `prepare-photo`, `send-photo` with a fake `PhotoDevice`), `tech-job/close-outbox` photo
      entries, rounds and dismiss
- [ ] 3. `npx expo install expo-image-manipulator` in `apps/mobile` (lockfile changes with it)
- [ ] 4. Feature `features/photos`: size, clean, port, expo adapter (lazy native module),
      prepare, send; door `index.ts`
- [ ] 5. `tech-job`: `photo` kind in the action list, hold rule, `savePhoto` and `useSavePhoto`
      on the door, OutboxBar text, `outbox.photoNotSent` in `i18n/en.ts`
- [ ] 6. Docs: `apps/mobile/AGENTS.md` (photos go through `features/photos`, never upload raw),
      `architecture.md` feature list if it lists mobile features
- [ ] 7. Device check (after merge, on a dev build): a geotagged portrait photo comes out upright,
      1600 px long edge, about 200-250 KB, with no GPS (exiftool). Note the result in the PR
- [ ] 8. `pnpm verify` green, reviewers, retro, PR ready
