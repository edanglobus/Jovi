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

  // B328, spec 2026-12-22-2308-help-screens.
  it("Given a neutral FormNote with announce, then it is a status that is read out, not an alert", () => {
    const view = mount(<FormNote announce>{AGAIN}</FormNote>);

    expect(view.host.querySelector('[role="status"]')?.textContent).toBe(AGAIN);
    expect(view.host.querySelector('[role="alert"]')).toBeNull();
    view.done();
  });
});
