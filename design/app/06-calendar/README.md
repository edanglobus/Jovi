# 06 Calendar

Spec: F11 in `agent-os/product/reference/product-spec.md`.  
Figma section: https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=51-1166

Owner + Technician · In-app calendar (V0). The owner sees one column per tech plus Unassigned; the tech sees an agenda. Later: drag to reschedule, time-off blocks (V1), Google Calendar sync (V2).

| Screen                                             | What it shows                                                                            | Size    | Figma                                                                                    |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------- | ------- | ---------------------------------------------------------------------------------------- |
| [6.1 Day by tech](6.1-day-by-tech.png)             | A column per tech plus Unassigned (waiting for accept). Colors = status. Red line = now. | 390x844 | [node 51:492](https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=51-492)   |
| [6.2 Tap an empty slot](6.2-tap-an-empty-slot.png) | Opens New job with the time and tech already filled in.                                  | 390x844 | [node 51:650](https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=51-650)   |
| [6.3 Overlap warning](6.3-overlap-warning.png)     | Assigning a busy tech warns first. Job length comes from the job type.                   | 390x844 | [node 51:776](https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=51-776)   |
| [6.4 Week](6.4-week.png)                           | Seven days at a glance. Tap a day to open it.                                            | 390x844 | [node 51:900](https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=51-900)   |
| [6.5 My schedule (tech)](6.5-my-schedule-tech.png) | Agenda for today and the week, with time, address and a 30-min reminder.                 | 390x844 | [node 51:1044](https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=51-1044) |

Images are 2x exports of the frames. For exact values (spacing, tokens, text) read the
node with the Figma MCP (`get_design_context`) before building.
