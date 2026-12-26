// @vitest-environment happy-dom
// B450, spec 2026-12-22-2330-log-in-v4: an error is heard on an iPhone too.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mount } from "../testing/phone";
import { FormNote, Input } from "./index";

const phone = vi.hoisted(() => ({ OS: "ios", say: vi.fn(), queue: vi.fn() }));
vi.mock("./haptic", () => ({ haptic: vi.fn() }));
vi.mock("react-native", async (load) => ({
  ...(await load<object>()),
  Platform: phone,
  AccessibilityInfo: {
    announceForAccessibility: phone.say,
    announceForAccessibilityWithOptions: phone.queue,
  },
}));

const WRONG = "Try again";
const EMPTY = "Enter your password";

beforeEach(() => {
  phone.OS = "ios";
  phone.say.mockClear();
  phone.queue.mockClear();
});

describe("useAnnounce", () => {
  it("Given an iPhone, when a field's error appears or changes, then each line is read out once", () => {
    const view = mount(<Input label="Password" hint="At least 10" />);
    expect(phone.say).not.toHaveBeenCalled();

    view.show(<Input label="Password" error={EMPTY} />);
    view.show(<Input label="Password" error={EMPTY} value="a" />);
    view.show(<Input label="Password" error={WRONG} />);

    expect(phone.say.mock.calls).toEqual([[EMPTY], [WRONG]]);
    view.done();
  });

  it("Given a FormNote, then only an error is read out", () => {
    const view = mount(<FormNote>{WRONG}</FormNote>);
    expect(phone.say).not.toHaveBeenCalled();
    view.show(<FormNote tone="error">{WRONG}</FormNote>);
    expect(phone.say.mock.calls).toEqual([[WRONG]]);
    view.done();
  });

  it("Given an error and a neutral line that show together, then the neutral one waits and cuts nothing off", () => {
    const view = mount(
      <>
        <FormNote tone="error">{WRONG}</FormNote>
        <FormNote announce>{EMPTY}</FormNote>
      </>,
    );

    expect(phone.say.mock.calls).toEqual([[WRONG]]);
    expect(phone.queue.mock.calls).toEqual([[EMPTY, { queue: true }]]);
    view.done();
  });

  it("Given Android, then its live region reads the line, and nothing is said twice", () => {
    phone.OS = "android";
    const view = mount(<FormNote tone="error">{WRONG}</FormNote>);
    expect(phone.say).not.toHaveBeenCalled();
    view.done();
  });
});
