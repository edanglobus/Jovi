# W10 Inventory (V1)

Spec: F14 (V1) in `agent-os/product/reference/product-spec.md`.  
Figma section: https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=80-5685

Owner · The desk view of stock: full table, approvals next to the movement log, and inventory numbers for Insights. Same components as the app.

| Screen                                                                     | What it shows                                                                                                                 | Size     | Figma                                                                                    |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | -------- | ---------------------------------------------------------------------------------------- |
| [W10.1 Inventory table + item](W10.1-inventory-table-item.png)             | Location picker and filter chips; status says where an item is low. Click a row: stock per place and movements in the drawer. | 1440x900 | [node 80:4462](https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=80-4462) |
| [W10.2 Restock requests + movements](W10.2-restock-requests-movements.png) | Approve with edited quantities on the left; the full movement log with filters and export on the right.                       | 1440x900 | [node 80:5210](https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=80-5210) |
| [W10.3 Inventory insights](W10.3-inventory-insights.png)                   | Stock value by place, parts cost by job type, margin, top items, dead stock, count variance by van.                           | 1440x900 | [node 80:5437](https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=80-5437) |

Images are 2x exports of the frames. For exact values (spacing, tokens, text) read the
node with the Figma MCP (`get_design_context`) before building.
