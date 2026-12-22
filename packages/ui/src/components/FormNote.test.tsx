// @vitest-environment happy-dom
// B450, spec 2026-12-22-2330-log-in-v4.
import { describe, expect, it, vi } from "vitest";
import { mount } from "../../testing/phone";
import { FormNote } from "../index";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));
vi.mock("react-native", async (load) =>
  (await import("../../testing/phone")).keepPhoneProps(await load<object>()),
);

const RESEND = "Resend in 0:24";
const AGAIN = "Try again";

describe("@jovi/ui FormNote", () => {
  it('Given FormNote, then it is a quiet line; with tone="error", then it is read out at once', () => {
    const view = mount(<FormNote>{RESEND}</FormNote>);
    expect(view.host.querySelector('[role="alert"]')).toBeNull();

    view.show(<FormNote tone="error">{AGAIN}</FormNote>);
    expect(view.host.querySelector('[role="alert"]')?.textContent).toBe(AGAIN);
    view.done();
  });
});
