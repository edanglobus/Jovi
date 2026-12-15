# References for B171

- `agent-os/product/scale-1000.md`: rows B170-B171; `backlog.md` row B171 (1600 px, JPEG ~70%, ~250 KB, no EXIF or GPS)
- `agent-os/product/reference/product-spec.md` F4 (close photo), F15 (offline queue, photos upload in the background), 8 (`job-media` shrunk ~200 KB, ids made on the device)
- `agent-os/product/reference/v0-acceptance.md` F15 (sent exactly once, even when retried)
- `specs/2026-12-15-1030-storage-base`: routes `startAttachmentUpload`, `finishAttachmentUpload`, buckets and limits (`packages/shared/src/contract/files.ts`)
- `specs/2026-12-14-2020-tech-offline`, `specs/2026-12-15-0715-offline-moves`: the one action list and rounds (`apps/mobile/src/features/tech-job/close-outbox.ts`, `hooks/use-close-outbox.ts`, `components/OutboxBar.tsx`)
- `apps/mobile/src/features/tech-job/hooks/phone-location.ts`: a port with a lazily loaded native adapter
- expo-image-manipulator SDK 58: https://docs.expo.dev/versions/v58.0.0/sdk/imagemanipulator/ (no word on metadata; forum report that re-encoding drops EXIF: https://forums.expo.io/t/image-manipulator-deletes-exif-data/74987)
- JPEG segments: APP0 JFIF, APP1 EXIF/XMP, APP2 ICC, APP13 IPTC, APP14 Adobe, COM, SOS
