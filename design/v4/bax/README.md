# Bax, the product's character (approved 2026-12-23)

Edan approved the character and the 15 screens on 2026-12-23. Figma page "09 Bax · the character" (412:36), file
https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk . Rules: `agent-os/specs/2026-12-23-1555-bax-character/shape.md`.

| Picture                   | Figma    | Row  | Shows                                                  |
| ------------------------- | -------- | ---- | ------------------------------------------------------ |
| `phone-start`             | 413:310  | B541 | Bax waves while the app opens                          |
| `phone-welcome`           | 413:334  | B541 | Waves beside a phone that shows the app                |
| `phone-first-day`         | 413:426  | B541 | Peeks over Get started                                 |
| `phone-no-jobs`           | 413:529  | B541 | Asleep, New job                                        |
| `phone-no-internet`       | 413:735  | B541 | Unplugged, Try again                                   |
| `phone-help`              | 413:865  | B541 | Sticker beside "Stuck? Ask me."                        |
| `phone-new-offer`         | 413:598  | B542 | Peeks over a new offer on the tech's Today             |
| `phone-setup-finished`    | 413:376  | B548 | Thumbs up after setup                                  |
| `phone-job-closed`        | 413:691  | B543 | Jumps and laughs with the split (moving)               |
| `phone-best-month`        | 413:791  | B544 | Trophy when a tech passes their best month             |
| `web-log-in`              | 413:1006 | B545 | The same picture under a title on one line             |
| `web-log-in-small-screen` | -        | B545 | Under 900 px: the same picture, small, beside the logo |
| `web-first-day`           | 413:1055 | B545 | Peeks over Get started                                 |
| `web-no-jobs`             | 413:1243 | B545 | Asleep, New job, Bring in old jobs                     |
| `email-invite-a-tech`     | 413:1367 | B546 | Waves in the invite email                              |
| `phone-notifications`     | 413:934  | B547 | Face beside three notices                              |

Log in and Welcome: he and the phone are one 3D picture (`poses/with-app.webp`): same floor and light, he stands beside the
phone, no word covered (Edan, 2026-12-23, after the approval). A new Today screen in the app needs a new picture.

`poses/` has the ready pictures (WebP, no background; also the Figma component set 414:60). `moving/` has the three
clips for a closed job: `idle` (4 s, loops), `cheer` (1.4 s, once), `laugh` (0.8 s, loops), and `closed`: 22 frames
of cheer and 8 of laugh in one picture (6 by 5, 360 px each), which the phone plays (without the 3 frames that repeat, B575). The names and amounts are made up.

In code he is `Mascot`, behind `features/brand`: a new name or look must not touch a screen.
