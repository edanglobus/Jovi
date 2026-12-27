// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-27-0200-phone-getting-around (B821): rows that load.
import { expect, it, vi } from "vitest";
import { mount, readAloud } from "../../testing/phone";
import { LoadingRows } from "../index";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));
vi.mock("react-native", async (load) =>
  (await import("../../testing/phone")).keepPhoneProps(await load<object>()),
);

it("Given rows that load, then there are as many as asked and a screen reader hears nothing of them", () => {
  const view = mount(<LoadingRows rows={3} shape="avatar" />);

  expect(view.host.querySelector('[aria-hidden="true"]')?.children).toHaveLength(3);
  expect(readAloud(view.host).trim()).toBe("");
  view.done();
});
