// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-23-2125-phone-my-month (B462): the four numbers, and employers side by side.
import { afterEach, describe, expect, it, vi } from "vitest";
import { keepPhoneProps, mount, readAloud } from "../../testing/phone";
import { ListRow } from "./ListRow";
import { NumberColumns } from "./NumberColumns";
import { StatStrip } from "./StatStrip";

/** The person's screen and text size; react-native-web always says 1. */
const screen = vi.hoisted(() => ({ width: 393, fontScale: 1 }));
vi.mock("react-native", async (original) => ({
  ...keepPhoneProps(await original<object>()),
  useWindowDimensions: () => ({ height: 852, scale: 3, ...screen }),
}));

afterEach(() => {
  Object.assign(screen, { width: 393, fontScale: 1 });
});

const ITEMS = ["Jobs done", "Per job", "Per day worked", "Canceled"].map((label) => ({
  label,
  value: "32",
  line: "on 17 days",
}));

describe("@jovi/ui StatStrip", () => {
  it.each([
    [1, 2],
    [2, 1],
  ])("Given text at %s, then %s numbers are side by side", (fontScale, inRow) => {
    Object.assign(screen, { fontScale });

    const view = mount(<StatStrip items={ITEMS} />);

    const card = view.host.firstElementChild;
    expect([...(card?.children ?? [])].map((row) => row.children.length)).toEqual(
      Array.from({ length: ITEMS.length / inRow }, () => inRow),
    );
    expect(view.host.textContent).toContain("Jobs done32on 17 days");
    view.done();
  });
});

describe("@jovi/ui NumberColumns", () => {
  const column = (name: string, amount: string) => ({ id: name, name, amount, lines: ["32 jobs"] });
  const TWO = [column("Bright Home", "$2,179"), column("Apex", "$1,147")];

  it("Given two names, then each has its own number and lines, and nothing adds them up", () => {
    const view = mount(<NumberColumns columns={TWO} />);

    expect(view.host.textContent).toBe("Bright Home$2,17932 jobsApex$1,14732 jobs");
    view.done();
  });

  it.each([
    ["393 wide", { width: 393, fontScale: 1 }, TWO, "flex-row"],
    ["320 wide", { width: 320, fontScale: 1 }, TWO, "flex-col"],
    ["text doubled", { width: 393, fontScale: 2 }, TWO, "flex-col"],
    [
      "three employers",
      { width: 393, fontScale: 1 },
      [...TWO, column("Keyway", "$900")],
      "flex-col",
    ],
  ])("Given %s, then they stand side by side only when there is room", (_, size, columns, look) => {
    Object.assign(screen, size);

    const view = mount(<NumberColumns columns={columns} />);

    expect(view.host.firstElementChild?.getAttribute("data-class")?.split(" ")).toContain(look);
    view.done();
  });
});

describe("@jovi/ui ListRow with a date", () => {
  it("Given `date`, then the row's button also says the day in words", () => {
    const view = mount(
      <ListRow
        date={{ weekday: "Fri", day: "25", title: "Friday, December 25" }}
        title="You owe $310.00"
        line="Settle up with Bright Home"
        onPress={() => undefined}
      />,
    );

    expect(view.host.textContent).toBe("Fri25You owe $310.00Settle up with Bright Home");
    expect(readAloud(view.one("button"))).toBe(
      "You owe $310.00, Settle up with Bright Home, Friday, December 25",
    );
    view.done();
  });
});
