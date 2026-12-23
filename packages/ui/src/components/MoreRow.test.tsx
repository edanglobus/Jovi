// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-23-1435-phone-new-job-short (B379), "Building blocks". Sizes: visual/phone-new-job.spec.ts.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mount, press, readAloud } from "../../testing/phone";
import { Badge, MoreRow } from "../index";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));
vi.mock("react-native", async (load) =>
  (await import("../../testing/phone")).keepPhoneProps(await load<object>()),
);

/** Every line of text, in order (react-native-web gives each `Text` a dir). */
const lines = (host: HTMLElement) =>
  [...host.querySelectorAll('[dir="auto"]')].map((line) => line.textContent);
const buttonNamed = (view: ReturnType<typeof mount>, name: string) => {
  const found = view.all("button").find((one) => readAloud(one).trim() === name);
  if (!found) throw new Error(`No button "${name}"`);
  return found;
};

const ROWS = "Rows";

describe("@jovi/ui MoreRow", () => {
  const onOpenChange = vi.fn();
  beforeEach(() => onOpenChange.mockClear());
  const row = (open: boolean) => (
    <MoreRow
      open={open}
      onOpenChange={onOpenChange}
      label="Add price, notes or source"
      title="Price, notes and source"
      hideLabel="Hide"
    >
      <Badge>{ROWS}</Badge>
    </MoreRow>
  );

  it("Given `MoreRow` closed, then its fields are not there and the link says it is collapsed", () => {
    const view = mount(row(false));

    const link = buttonNamed(view, "Add price, notes or source");
    press(link);

    expect(lines(view.host)).toEqual(["Add price, notes or source"]);
    expect(link.getAttribute("aria-expanded")).toBe("false");
    expect(onOpenChange.mock.calls).toEqual([[true]]);
    view.done();
  });

  it("Given `MoreRow` open, then the title, Hide and the fields show", () => {
    const view = mount(row(true));

    press(buttonNamed(view, "Hide"));

    expect(lines(view.host)).toEqual(["Price, notes and source", "Hide", ROWS]);
    expect(readAloud(view.one("heading"))).toBe("Price, notes and source");
    expect(onOpenChange.mock.calls).toEqual([[false]]);
    view.done();
  });
});
