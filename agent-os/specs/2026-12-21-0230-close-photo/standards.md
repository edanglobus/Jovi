# Standards for B67

- `mobile/features.md`, `global/encapsulation.md`: `tech-job` uses `photos` only through its door; logic in plain `.ts` so vitest covers it; screens thin
- `api/integrations.md` (same idea on the phone): the image picker behind the `PhotoPicker` port with a fake; the expo adapter is thin and loaded lazily
- `global/constants-and-text.md`: text through `t()` (`close.photo.*`), colors and spacing from tokens, bucket limits from `storageBuckets`
- `global/errors.md`, `global/logging.md`: local code `photo_no_permission` plus B171's codes; signed urls never in a reason, error or log
- `security/input-and-data.md`: only the shrunk, cleaned JPEG leaves the phone (no raw photo, no GPS)
- `api/http-contract.md`: B170 routes used as they are; no new route
- `testing/tdd.md`, `testing/test-types.md`, `testing/permission-matrix.md`: one test per acceptance line; business A vs B, handed-back job 404
