# 03 Close the job

Spec: F4, F6 in `agent-os/product/reference/product-spec.md`.  
Figma section: https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=40-305

Technician · Closing asks one thing per step, then shows the split and sends the customer a receipt.

| Screen                                              | What it shows                                                      | Size    | Figma                                                                                  |
| --------------------------------------------------- | ------------------------------------------------------------------ | ------- | -------------------------------------------------------------------------------------- |
| [3.1 Enter the amount](3.1-enter-the-amount.png)    | One question, a number pad.                                        | 390x844 | [node 16:43](https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=16-43)   |
| [3.2 Job summary](3.2-job-summary.png)              | Two numbers that matter.                                           | 390x844 | [node 16:116](https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=16-116) |
| [3.3 Sent, with a toast](3.3-sent-with-a-toast.png) | Short, at the top, disappears after 4 s. Undo when it makes sense. | 390x844 | [node 20:109](https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=20-109) |

Images are 2x exports of the frames. For exact values (spacing, tokens, text) read the
node with the Figma MCP (`get_design_context`) before building.
