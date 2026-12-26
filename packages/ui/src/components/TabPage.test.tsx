// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-23-0038-phone-shell-v4 (Tab page). Looks: visual/phone-shell.spec.ts.
import { describe, expect, it, vi } from "vitest";
import { mount, press, readAloud } from "../../testing/phone";
import { Badge, Button, Logo, TabPage } from "../index";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));
vi.mock("react-native", async (load) =>
  (await import("../../testing/phone")).keepPhoneProps(await load<object>()),
);

const ROWS = "Rows";
const SAVED = "Saved sets";

/** Every line of text on the page, empty ones too (react-native-web gives each `Text` a dir). */
const lines = (host: HTMLElement) =>
  [...host.querySelectorAll('[dir="auto"]')].map((line) => line.textContent);
const isBefore = (one: Element, other: Element) =>
  Boolean(one.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING);

describe("@jovi/ui TabPage", () => {
  it("Given a title, then it is a heading", () => {
    const view = mount(
      <TabPage title="Money" topInset={59}>
        <Badge>{ROWS}</Badge>
      </TabPage>,
    );

    const heading = view.one("heading");

    expect(readAloud(heading)).toBe("Money");
    expect(view.host.textContent).toContain(ROWS);
    view.done();
  });

  it("Given a subtitle, then it is under the title; given none, then no empty line is drawn", () => {
    const page = (subtitle?: string) => (
      <TabPage title="Today" topInset={59} {...(subtitle ? { subtitle } : {})}>
        <Badge>{ROWS}</Badge>
      </TabPage>
    );
    const view = mount(page("4 jobs · $895 booked"));

    const withSubtitle = lines(view.host);
    view.show(page());
    const without = lines(view.host);

    expect(withSubtitle).toEqual(["Today", "4 jobs · $895 booked", "Rows"]);
    expect(without).toEqual(["Today", "Rows"]);
    view.done();
  });

  it("Given start and end, then they are before and after the title", () => {
    const view = mount(
      <TabPage
        title="Today"
        topInset={59}
        start={<Logo label="Servlex" mark={{ uri: "data:," }} collapsed />}
        end={<Button>{SAVED}</Button>}
      >
        <Badge>{ROWS}</Badge>
      </TabPage>,
    );
    const heading = view.one("heading");
    const logo = view.host.querySelector('[aria-label="Servlex"]') as HTMLElement;

    const order = [isBefore(logo, heading), isBefore(heading, view.one("button"))];

    expect(order).toEqual([true, true]);
    view.done();
  });

  // B480, spec 2026-12-23-1434-phone-team-invites.
  it("Given back, then it is a button above the title; given a `TabPage` without it, then it looks as before", () => {
    const onPress = vi.fn();
    const page = (back?: { label: string; onPress: () => void }) => (
      <TabPage title="Team" topInset={59} {...(back ? { back } : {})}>
        <Badge>{ROWS}</Badge>
      </TabPage>
    );
    const view = mount(page());
    const without = { lines: lines(view.host), buttons: view.all("button").length };

    view.show(page({ label: "Me", onPress }));
    const back = view.one("button");
    press(back);

    expect(without).toEqual({ lines: ["Team", "Rows"], buttons: 0 });
    expect(readAloud(back)).toContain("Me");
    expect(isBefore(back, view.one("heading"))).toBe(true);
    expect(onPress).toHaveBeenCalledTimes(1);
    view.done();
  });

  // B473, spec 2026-12-26-1900-phone-setup-first-steps.
  it("Given steps, then how far it is shows above the title, with its words for a screen reader", () => {
    const view = mount(
      <TabPage title="Team" topInset={59} steps={{ label: "Step 1 of 2", value: 1, max: 2 }}>
        <Badge>{ROWS}</Badge>
      </TabPage>,
    );

    const bar = view.one("progressbar");

    expect(bar.getAttribute("aria-label")).toBe("Step 1 of 2");
    expect(bar.children).toHaveLength(2);
    expect(isBefore(bar, view.one("heading"))).toBe(true);
    view.done();
  });
});
