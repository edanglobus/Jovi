# 01 Create a job

Spec: F1 in `agent-os/product/reference/product-spec.md`.  
Figma section: https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=50-785

Owner · One full-height sheet, aiming for a job sent in 30 seconds. Opens from + in the command bar, “New job” on a customer, or “Duplicate” on a past job. Built only from library components.

| Screen                                             | What it shows                                                                                                                                | Size     | Figma                                                                                  |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | -------- | -------------------------------------------------------------------------------------- |
| [1.1 Phone first](1.1-phone-first.png)             | Phone is the first field. A known customer fills in name and last address, with a chip showing past jobs.                                    | 390x844  | [node 50:344](https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=50-344) |
| [1.2 The whole form](1.2-the-whole-form.png)       | Everything in one scroll: address + apt note, job type (adds car fields and a usual price), when, urgent, price, source, notes, who gets it. | 390x1910 | [node 50:418](https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=50-418) |
| [1.3 Duplicate warning](1.3-duplicate-warning.png) | Same phone already has an open job. Open it, or create anyway.                                                                               | 390x844  | [node 50:589](https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=50-589) |
| [1.4 Pick techs](1.4-pick-techs.png)               | “Pick techs” option: choose who gets the offer.                                                                                              | 390x844  | [node 50:647](https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=50-647) |
| [1.5 Sent](1.5-sent.png)                           | Back on Today. The toast and job card show “Offered to 3 · waiting”.                                                                         | 390x844  | [node 50:706](https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=50-706) |

Images are 2x exports of the frames. For exact values (spacing, tokens, text) read the
node with the Figma MCP (`get_design_context`) before building.
