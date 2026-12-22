# Design v4 (new look, 2026-12-22)

The new look for web and phone (ADR 0022), Ledger v4.4. Figma page "08 New look · v4" in file
https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk . Rules, frame ids and structure:
`agent-os/specs/2026-12-22-0100-ui-shift-v4/shape.md`. Rows B337-B355 build it.

| Picture              | Figma    | Shows                                                                                         |
| -------------------- | -------- | --------------------------------------------------------------------------------------------- |
| `foundations.png`    | 288:230  | Jovi blue, warm ink and paper scale, status colors, Inter type, radius                        |
| `components.png`     | 287:36   | Icons, Button (pill, all states), Badge (dot + text), Checkbox, Avatar, Input, Nav, Segmented |
| `screens-ledger.png` | 303:1707 | Ledger v4.4: web Jobs, web Today, phone Today, Job, Close the job, Motion and feel card       |

`ux-review/` has the approved Today, Job, Close, New job and Money screens. They win over the same
screens in `screens-ledger.png`.

Screens not drawn in v4 are built from the v4 components with the same rules. While the move
runs, older folders here still show the v3 look; B355 re-exports everything with `design-sync`.
