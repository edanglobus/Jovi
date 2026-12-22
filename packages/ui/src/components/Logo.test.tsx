// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-22-2350-logo-inside-the-apps.
import { describe, expect, it, vi } from "vitest";
import { mount } from "../../testing/phone";
import { Logo } from "../index";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));
vi.mock("react-native", async (load) =>
  (await import("../../testing/phone")).keepPhoneProps(await load<object>()),
);

describe("@jovi/ui Logo", () => {
  it("Given the phone's Logo with collapsed, then only the icon shows and a screen reader hears the name once", () => {
    const view = mount(<Logo label="Servlex" mark={{ uri: "data:," }} collapsed />);

    expect(view.host.textContent).toBe("");
    expect(view.host.innerHTML.match(/Servlex/g)).toHaveLength(1);
    expect(view.host.innerHTML).toContain('aria-label="Servlex"');
    view.done();
  });
});
