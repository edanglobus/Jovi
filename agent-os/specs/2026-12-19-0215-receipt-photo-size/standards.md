# Standards for B237

- `global/constants-and-text.md`: `RECEIPT_LONG_EDGE`, `RECEIPT_QUALITY` named constants next to B171's; limits from `storageBuckets` and `attachmentBucket` in `@jovi/shared`
- `mobile/features.md`, `global/encapsulation.md`: changes stay in `features/photos`; `tech-job` uses it through `index.ts`
- `security/input-and-data.md`: EXIF and GPS removed from receipts too
- `api/http-contract.md`: B170 routes used as they are, with the photo's own kind
- `testing/tdd.md`, `testing/test-types.md`: one test per acceptance line, fake `PhotoDevice`
