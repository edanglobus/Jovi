// @vitest-environment happy-dom
// Spec: agent-os/specs/2027-01-02-0010-customer-filters (Phone)
import { expect, it, vi } from "vitest";
import { mount } from "../../testing/phone";
import { RangeFields } from "../index";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));

it("Given a range, then each end has its own name and what was typed, and an error is read out", () => {
  const view = mount(
    <RangeFields
      label="Paid you"
      words={{ from: "From", to: "To", any: "Any" }}
      inputMode="decimal"
      from="$300"
      to=""
      error="Enter a number"
      onChange={() => undefined}
      onDone={() => undefined}
    />,
  );
  const fields = [...view.host.querySelectorAll("input")];

  expect(fields.map((one) => [one.getAttribute("aria-label"), one.value, one.placeholder])).toEqual(
    [
      ["Paid you, From", "$300", "Any"],
      ["Paid you, To", "", "Any"],
    ],
  );
  expect(view.host.querySelector('[role="alert"]')?.textContent).toBe("Enter a number");
  view.done();
});
