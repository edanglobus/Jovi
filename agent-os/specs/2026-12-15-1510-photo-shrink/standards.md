# Standards for B171

- `mobile/features.md`, `global/encapsulation.md`: new `photos` feature, one door; `tech-job` uses it only through `index.ts`; logic in plain `.ts` files so vitest covers it
- `api/integrations.md` (same idea on the phone): device and vendor code behind the `PhotoDevice` port with a fake; the expo adapter is thin
- `global/constants-and-text.md`: `PHOTO_LONG_EDGE`, `PHOTO_QUALITY` constants; limits from `storageBuckets` in `@jovi/shared`; text through `t()`
- `global/errors.md`, `global/logging.md`: local codes `photo_too_big`, `photo_unreadable`, `photo_not_saved`, `photo_not_kept`, `photo_missing`, `upload_refused`; signed urls never in a reason, error or log
- `security/input-and-data.md`, `security/secrets.md`: GPS and other EXIF never leave the phone; signed links never stored
- `api/http-contract.md`: B170 routes used as they are; the phone's id makes retries safe
- `testing/tdd.md`, `testing/test-types.md`, `testing/permission-matrix.md`: one test per acceptance line; person A vs B on one phone, 404 and 403 refusals
