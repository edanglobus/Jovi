// B334: priced lines and totals (design v0-release web-estimate). The fold at 560 px of card is
// looked at in the two stories.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Input, LineItems } from "./index";

const LABELS = { item: "Item", quantity: "Qty", price: "Price", total: "Total" };
const row = { id: "a", item: "Rekey cylinder", quantity: "2", price: "$45.00", total: "$90.00" };

describe("@jovi/ui/web LineItems", () => {
  it("Given text rows, then each cell holds its own label, and the seen header is hidden from screen readers", () => {
    const out = renderToStaticMarkup(
      <LineItems label="Items" labels={LABELS} rows={[row]} totals={[]} />,
    );
    const line = out.match(/<li.*?<\/li>/)?.[0].replace(/<[^>]*>/g, "|") ?? "";

    expect(line).toMatch(/Item\|+Rekey cylinder\|+Qty\|+2\|+Price\|+\$45\.00\|+Total\|+\$90\.00/);
    expect(out).toMatch(/<section aria-label="Items"/);
    expect(out).toMatch(/<div aria-hidden="true"[^>]*><span>Item<\/span>/);
  });

  it("Given a field as a cell, a remove button, an add button, totals and a note, then all of them show in that order", () => {
    const out = renderToStaticMarkup(
      <LineItems
        label="Items"
        labels={LABELS}
        rows={[
          {
            ...row,
            price: <Input label="Price of a" hideLabel />,
            remove: { label: "Remove Rekey", onRemove: () => undefined },
          },
        ]}
        add={<button type="button">Add item</button>}
        totals={[
          { label: "Subtotal", value: "$90.00" },
          { label: "Sum", value: "$97.43", strong: true },
        ]}
        note="Save to see it"
      />,
    );

    const at = [
      "Remove Rekey",
      "Price of a",
      "Add item",
      "Subtotal",
      "$97.43",
      "Save to see it",
    ].map((words) => out.indexOf(words));
    expect(at).not.toContain(-1);
    expect(at).toEqual([...at].sort((a, b) => a - b));
  });

  it("Given plain, then it draws no box of its own", () => {
    const boxOf = (plain: boolean) =>
      renderToStaticMarkup(
        <LineItems label="Items" labels={LABELS} rows={[row]} totals={[]} plain={plain} />,
      ).match(/<section[^>]*>/)?.[0];

    expect(boxOf(false)).toMatch(/rounded-sheet.*bg-bg-surface/);
    expect(boxOf(true)).not.toMatch(/rounded|border-solid|bg-/);
  });
});
