// Spec: agent-os/specs/2026-12-22-2010-web-on-phones (Pages, B416). happy-dom has no layout, so
// these pin the hooks the phone CSS needs; the look is checked in a real browser at 390 px.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DrawerPanel } from "./Drawer";
import { Table } from "./Table";

function mount(node: React.ReactElement) {
  const host = document.createElement("div");
  host.innerHTML = renderToStaticMarkup(node);
  return host;
}

describe("Pages on a phone (B416)", () => {
  it.each([
    ["read only", undefined],
    ["pickable", () => undefined],
  ])(
    "Given a table, then each cell carries its column's header for the phone look (%s rows)",
    (_, onSelect) => {
      const host = mount(
        <Table
          columns={[
            { key: "name", header: "Customer", cell: (row) => row.id },
            { key: "phone", header: "Phone", cell: () => "555" },
          ]}
          rows={[{ id: "Ann" }]}
          onSelect={onSelect}
        />,
      );

      expect(host.querySelector("table")?.hasAttribute("data-phone-rows")).toBe(true);
      expect([...host.querySelectorAll("td")].map((one) => one.dataset.label)).toEqual([
        "Customer",
        "Phone",
      ]);
    },
  );

  it("Given a drawer with a footer, then its buttons may wrap", () => {
    const host = mount(
      <DrawerPanel title="Job" titleId="t" onClose={() => undefined} footer={<span>Edit</span>}>
        body
      </DrawerPanel>,
    );

    expect(host.querySelector("footer")?.style.flexWrap).toBe("wrap");
  });
});
