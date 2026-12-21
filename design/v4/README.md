# Design v4 (new look, 2026-12-22)

The new look for web and phone (ADR 0022). Figma page "08 New look · v4" in file
https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk . Rules, frame ids and structure:
`agent-os/specs/2026-12-22-0100-ui-shift-v4/shape.md`. Rows B337-B355 build it.

| Picture                     | Figma   | Shows                                                                                         |
| --------------------------- | ------- | --------------------------------------------------------------------------------------------- |
| `foundations.png`           | 288:230 | Jovi blue and gray scales, status colors, Inter type, radius                                  |
| `components.png`            | 287:36  | Icons, Button (all states), Badge, Checkbox, Avatar, Input, Nav item, Segmented, Tab bar item |
| `web-jobs-and-today.png`    | 290:200 | Web shell, Jobs table page (290:201), Today dashboard (290:623)                               |
| `phone-today-job-close.png` | 291:434 | Phone Today (291:435), Job (291:581), Close the job (291:675)                                 |

Screens not drawn in v4 are built from the v4 components with the same rules. While the move
runs, older folders here still show the v3 look; B355 re-exports everything with `design-sync`.
