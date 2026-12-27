// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-27-1120-new-job-any-order (B858): the card of phone, name and address.
import { describe, expect, it, vi } from "vitest";
import { mount, textElement } from "../../testing/phone";
import { GroupCard, InputRow } from "../index";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));
vi.mock("react-native", async (load) =>
  (await import("../../testing/phone")).keepPhoneProps(await load<object>()),
);

const field = (view: ReturnType<typeof mount>) => view.host.querySelector("input") as HTMLElement;

describe("@jovi/ui InputRow", () => {
  it("Given an InputRow with a note on its label, then both show over the field and name it, once", () => {
    const view = mount(
      <GroupCard>
        <InputRow icon="user" label="Name" labelNote="4 past jobs" value="Maria Lopez" />
      </GroupCard>,
    );

    expect(field(view).getAttribute("aria-label")).toBe("Name, 4 past jobs");
    expect(field(view).getAttribute("value")).toBe("Maria Lopez");
    expect(
      textElement(view.host, "Name, 4 past jobs").closest('[aria-hidden="true"]'),
    ).not.toBeNull();
    view.done();
  });

  it("Given an error, then it takes the hint's place and is said with the field", () => {
    const view = mount(<InputRow icon="phone" label="Phone" hint="US numbers" error="Required" />);

    expect(view.host.textContent).toBe("PhoneRequired");
    expect(field(view).getAttribute("data-hint")).toBe("Required");
    expect(view.one("alert").textContent).toBe("Required");
    view.done();
  });
});
