// @vitest-environment happy-dom
// B353, spec 2026-12-22-0900-ux-review.
import { describe, expect, it, vi } from "vitest";
import { mount, readAloud } from "../../testing/phone";
import { AmountInput, CountRow, MoneyLines } from "../index";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));
vi.mock("react-native", async (load) =>
  (await import("../../testing/phone")).keepPhoneProps(await load<object>()),
);

describe("@jovi/ui AmountInput and MoneyLines", () => {
  it("Given an amount field, then its label names it and the number keys open", () => {
    const view = mount(
      <AmountInput
        label="Customer paid"
        value="$185"
        placeholder="$0.00"
        onChangeText={() => undefined}
      />,
    );
    const field = view.host.querySelector("input");

    expect(field?.getAttribute("aria-label")).toBe("Customer paid");
    expect(field?.getAttribute("inputmode")).toBe("decimal");
    expect(field?.value).toBe("$185");
    view.done();
  });

  it("Given lines, then each is read with its amount, and money that comes to you is green", () => {
    const view = mount(
      <MoneyLines
        lines={[
          { key: "keep", label: "You keep", amount: "$72.55", look: "positive" },
          { key: "give", label: "You give the business", amount: "$112.45" },
        ]}
        note="35% of the job"
      />,
    );
    const said = readAloud(view.host);

    expect(said).toContain("You keep");
    expect(said).toContain("$112.45");
    expect(said).toContain("35% of the job");
    expect(view.host.innerHTML.match(/text-status-success/g)).toHaveLength(1);
    view.done();
  });

  it("Given a part, then less, more and remove each say which part they are for", () => {
    const pressed: string[] = [];
    const view = mount(
      <CountRow
        title="Key blank"
        line="$4.00 each"
        count={2}
        onLess={() => pressed.push("less")}
        onMore={() => pressed.push("more")}
        onRemove={() => pressed.push("remove")}
        words={{
          remove: "Remove",
          less: "One less: Key blank",
          more: "One more: Key blank",
          removeNamed: "Remove Key blank",
        }}
      />,
    );
    for (const label of ["One less: Key blank", "One more: Key blank", "Remove Key blank"]) {
      view.host.querySelector<HTMLElement>(`[aria-label="${label}"]`)?.click();
    }

    expect(pressed).toEqual(["less", "more", "remove"]);
    view.done();
  });
});
