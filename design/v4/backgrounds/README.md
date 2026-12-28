# Backgrounds and dark mode (Ledger v4.4, approved 2026-12-25)

Edan approved the 16 screens on 2026-12-25. Figma page "08 New look · v4", section 440:6589, file
https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk . Rules and color values:
`agent-os/specs/2026-12-25-2235-backgrounds-dark-mode/shape.md`.

| Picture                 | Figma    | Row        | Shows                                                   |
| ----------------------- | -------- | ---------- | ------------------------------------------------------- |
| `phone-clean`           | 441:6555 | -          | The default, today's colors                             |
| `phone-sky`             | 441:6686 | B676       | Soft blue                                               |
| `phone-sand`            | 441:6817 | B676       | Warm                                                    |
| `phone-sage`            | 441:6948 | B676       | Soft green                                              |
| `phone-dark`            | 441:7705 | B674       | Today in Dark                                           |
| `phone-dark-job`        | 441:7836 | B674       | A job at night                                          |
| `phone-street-morning`  | 441:7079 | B676       | Bax's street on a busy day: the first card doesn't move |
| `phone-street-evening`  | 441:7240 | B676       | From 17:00 in Light                                     |
| `phone-street-dark`     | 441:7383 | B676       | The street in Dark, with jobs                           |
| `phone-street-all-done` | 441:7559 | B676       | All jobs done, he sleeps                                |
| `phone-me`              | 441:7938 | B675       | Where Appearance is                                     |
| `phone-appearance`      | 441:8038 | B675, B676 | Look and Background                                     |
| `phone-appearance-dark` | 441:8277 | B675, B676 | The same page in Dark                                   |
| `web-street`            | 441:8531 | B673       | Today with the street                                   |
| `web-dark`              | 441:8890 | B672       | Today in Dark                                           |
| `web-appearance`        | 441:9168 | B672, B673 | A new tab in Settings                                   |

`scenes/` has the street with no Bax, as SVG: phone morning, evening and night, and web morning. The web's evening and night use
the colors of the phone's. Bax's poses are in `../bax/poses`. The names and amounts are made up.

## Six more (approved 2026-12-26)

Edan picked all six. Figma section 453:6589 on the same page. Rules: `agent-os/specs/2026-12-26-1800-more-backgrounds/shape.md`.
Each picture has the phone and the web, in Light and Dark. The drawings are code: `packages/tokens/src/scenes`.

| Picture         | Row              | Changes with the day               |
| --------------- | ---------------- | ---------------------------------- |
| `more/road`     | B780, B781, B782 | Pins turn green as jobs close      |
| `more/workshop` | B780, B781, B782 | No. Bax has the wrench of the wall |
| `more/town`     | B780, B781, B782 | No                                 |
| `more/lights`   | B780, B781, B782 | Rooms light up as jobs close       |
| `more/kites`    | B780, B781, B782 | No. In Dark: star pictures         |
| `more/close`    | B780, B781, B782 | No                                 |

## The whole page (approved 2026-12-28)

Edan approved these: the background fills every main page and stays while the page scrolls. They win over the pictures above, where
it stands by Today's title only. The built screens: Figma page "10 The app · release 2026-12-28", section 478:36. Rules: `agent-os/specs/2026-12-28-1000-full-page-backgrounds/shape.md`.

| Picture                       | Shows                                                        |
| ----------------------------- | ------------------------------------------------------------ |
| `full-page/1-iphone`          | Today at the top, scrolled, at its end and in Dark, and Jobs |
| `full-page/2-web`             | Today at the top, scrolled and in Dark, and Money            |
| `full-page/3-all-backgrounds` | Every background                                             |
