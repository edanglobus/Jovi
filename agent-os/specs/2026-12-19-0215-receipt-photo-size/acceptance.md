# Acceptance: Receipt photos keep a larger size (B237)

Each line becomes one test with the same words (vitest, pure TS, fake `PhotoDevice` and fake
senders). Sources: Edan's answer in #288, B171 spec, `scale-1000.md` rows B170-B171.

## Size per kind

- [x] Given a 4032 x 3024 receipt photo, when it is prepared, then it is shrunk to 2400 x 1800 as JPEG with quality 0.8
- [x] Given a 3024 x 4032 receipt photo, when it is prepared, then it is shrunk to 1800 x 2400
- [x] Given a 4032 x 3024 job photo, when it is prepared, then it is still shrunk to 1600 x 1200 with quality 0.7
- [x] Given a 2000 x 1500 receipt photo, when it is prepared, then it keeps 2000 x 1500 and is still saved again as JPEG
- [x] Given the kinds `photo` and `receipt`, when their rule is read, then `photo` is 1600 px at 0.7 and `receipt` is 2400 px at 0.8

## Metadata removed

- [x] Given the shrinker hands back a receipt JPEG that still has EXIF with GPS, when it is prepared, then the kept file has no EXIF

## Limits

- [x] Given a prepared receipt photo of 6 MB (over `job-media`, under `receipts`), when it is checked, then it is kept
- [x] Given a prepared receipt photo over the `receipts` limit, when it is checked, then the answer is `photo_too_big` and nothing is kept
- [x] Given a prepared job photo of 6 MB, when it is checked, then the answer is still `photo_too_big`

## Send

- [x] Given a kept receipt photo, when it is sent, then start is asked with kind `receipt`
- [x] Given a kept job photo from the action list, when it is sent, then start is asked with kind `photo`
- [x] Given a job photo is saved through `savePhoto`, when it is prepared, then it uses the `photo` rule

## Permissions

- [x] No new permission: start's 404 and 403 for a receipt are B170's and B171's rules (covered by their tests); no new line

## Out of scope

- The Expenses > Add receipt screen and a receipt kind in the offline action list (no approved
  phone design or expenses feature yet); that item passes `kind: "receipt"`
- PDF receipts, more than one page, cropping or straightening a receipt
- Any API, contract or migration change: `receipts` already takes 10 MB images
