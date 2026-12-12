# 11 Inventory (V1)

Spec: F14 (V1) in `agent-os/product/reference/product-spec.md`.  
Figma section: https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=79-3223

Owner + Technician · Warehouse and every van. Feeds Close job (parts used → split), Money (parts paid back first), Insights (parts cost, margin, dead stock) and History (movements, export). Techs see only their van and never warehouse costs.

| Screen                                                       | What it shows                                                                                                         | Size    | Figma                                                                                    |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- | ------- | ---------------------------------------------------------------------------------------- |
| [11.1 Inventory (owner)](11.1-inventory.png)                 | Low stock first with red counts, then every item. Location picker, scan and + at the top. Reached from Me › Business. | 390x844 | [node 78:1696](https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=78-1696) |
| [11.2 Item detail](11.2-item-detail.png)                     | Photo, prices and margin, stock per place with min levels, and every movement.                                        | 390x844 | [node 78:2640](https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=78-2640) |
| [11.3 Add item](11.3-add-item.png)                           | Bottom sheet. Scan first: a known barcode fills the name and SKU.                                                     | 390x844 | [node 78:2748](https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=78-2748) |
| [11.4 Receive stock](11.4-receive-stock.png)                 | Supplier, items with steppers, receipt photo. Cost feeds the average.                                                 | 390x844 | [node 78:2825](https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=78-2825) |
| [11.5 Restock requests](11.5-restock-requests.png)           | Approvals queue. Edit the quantity, then approve or decline.                                                          | 390x844 | [node 78:2921](https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=78-2921) |
| [11.6 My van (tech)](11.6-my-van-tech.png)                   | The tech’s own stock only. Low items on top, Request restock, I bought a part.                                        | 390x844 | [node 79:1981](https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=79-1981) |
| [11.7 Parts used (close job)](11.7-parts-used-close-job.png) | New step 2 of 3 in Close job. Pick, scan or recent; paid-by set for you; split updates live.                          | 390x844 | [node 79:2894](https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=79-2894) |
| [11.8 Stock count](11.8-stock-count.png)                     | Count per place. Differences are highlighted and summed before confirming.                                            | 390x844 | [node 79:3007](https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=79-3007) |
| [11.9 Movements](11.9-movements.png)                         | Every in, out and move with search, filter chips and Excel export.                                                    | 390x844 | [node 79:3123](https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=79-3123) |

Images are 2x exports of the frames. For exact values (spacing, tokens, text) read the
node with the Figma MCP (`get_design_context`) before building.
