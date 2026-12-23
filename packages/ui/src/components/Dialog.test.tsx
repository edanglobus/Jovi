// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-23-1433-phone-money-v4 (B381, large text). No layout here: how it looks
// is in the spec's visuals.
import { describe, expect, it, vi } from "vitest";
import { mount } from "../../testing/phone";
import { Dialog } from "../index";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));

describe("@jovi/ui Dialog", () => {
  it("Given large text, then the words scroll, and why it failed and both buttons stay in sight outside the scroll", () => {
    const action = (label: string) => ({ label, onPress: vi.fn() });
    const view = mount(
      <Dialog
        inline
        visible
        title="Mark $310.00 as received?"
        body="Confirm that Dani paid you."
        failed="Couldn't complete settlement"
        main={action("Try again")}
        second={action("Cancel")}
        onClose={vi.fn()}
      />,
    );
    const scrolls = [...view.host.querySelectorAll<HTMLElement>("*")].find((one) =>
      /auto|scroll/.test(getComputedStyle(one).overflowY),
    );

    expect(scrolls?.textContent).toContain("Mark $310.00 as received?");
    expect(scrolls?.textContent).not.toMatch(/Couldn't complete|Try again|Cancel/);
    expect(view.host.textContent).toContain("Couldn't complete settlement");
    expect(view.all("button").map((one) => one.textContent)).toEqual(["Try again", "Cancel"]);
    view.done();
  });
});
