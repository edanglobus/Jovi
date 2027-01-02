// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-23-1046-who-should-take-it (B377), "Screen reader and motion". Looks and motion:
// visual/phone-sheet.spec.ts.
import { describe, expect, it, vi } from "vitest";
import { mount, press, readAloud } from "../../testing/phone";
import { Badge, NewGroups, SheetPage } from "../index";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));
vi.mock("react-native", async (load) =>
  (await import("../../testing/phone")).keepPhoneProps(await load<object>()),
);

const ROWS = "Rows";
/** Every line of text on the sheet (react-native-web gives each `Text` a dir). */
const lines = (host: HTMLElement) =>
  [...host.querySelectorAll('[dir="auto"]')].map((line) => line.textContent);

describe("@jovi/ui SheetPage", () => {
  it("Given SheetPage, then its title is a heading and comes first", () => {
    const view = mount(
      <SheetPage
        title="Who should take it?"
        subtitle="Car key"
        note="Assign or offer"
        bottomInset={34}
      >
        <Badge>{ROWS}</Badge>
      </SheetPage>,
    );

    const heading = view.one("heading");

    expect(readAloud(heading)).toBe("Who should take it?");
    expect(lines(view.host)).toEqual(["Who should take it?", "Car key", "Rows", "Assign or offer"]);
    view.done();
  });

  it("Given a long name as the way back, then it stays on one line", () => {
    const view = mount(
      <NewGroups>
        <SheetPage
          title="Ask more people"
          action={{ label: "Maximiliana Featherstonehaugh-Cholmondeley", onPress: () => undefined }}
          bottomInset={0}
        >
          <Badge>{ROWS}</Badge>
        </SheetPage>
      </NewGroups>,
    );

    const back = view.one("button").querySelector('[dir="auto"]');

    expect(back?.getAttribute("data-lines")).toBe("1");
    view.done();
  });

  it("Given no subtitle and no note, then no empty line is drawn", () => {
    const view = mount(
      <SheetPage title="Who should take it?" bottomInset={0}>
        <Badge>{ROWS}</Badge>
      </SheetPage>,
    );

    const shown = lines(view.host);

    expect(shown).toEqual(["Who should take it?", "Rows"]);
    view.done();
  });

  // B1013, spec 2027-01-02-0800-built-app-review.
  it("Given `close`, then an X with its name stands after the title and closes", () => {
    const onPress = vi.fn();
    const view = mount(
      <SheetPage title="Who takes Nina?" bottomInset={0} close={{ label: "Close", onPress }}>
        <Badge>{ROWS}</Badge>
      </SheetPage>,
    );

    const button = view.one("button");
    press(button);

    expect(button.getAttribute("aria-label")).toBe("Close");
    expect(onPress).toHaveBeenCalledOnce();
    view.done();
  });

  // B480, spec 2026-12-23-1434-phone-team-invites.
  it("Given an action, then it is a button after the title that can be turned off; given a `SheetPage` without it, then it looks as before", () => {
    const onPress = vi.fn();
    const sheet = (action?: { label: string; onPress: () => void; disabled?: boolean }) => (
      <SheetPage title="Invite a tech" bottomInset={0} {...(action ? { action } : {})}>
        <Badge>{ROWS}</Badge>
      </SheetPage>
    );
    const view = mount(sheet());
    const without = { lines: lines(view.host), buttons: view.all("button").length };

    view.show(sheet({ label: "Cancel", onPress }));
    const drawn = lines(view.host);
    press(view.one("button"));
    view.show(sheet({ label: "Cancel", onPress, disabled: true }));
    press(view.one("button"));

    expect(without).toEqual({ lines: ["Invite a tech", "Rows"], buttons: 0 });
    expect(drawn).toEqual(["Invite a tech", "Cancel", "Rows"]);
    expect(onPress).toHaveBeenCalledTimes(1);
    view.done();
  });

  // Spec: agent-os/specs/2026-12-25-2050-iphone-screens (B640). How it scrolls: visual/phone-sheet.spec.ts.
  it("Given `titleEnd` and an action, then both stand after the title, before what scrolls", () => {
    const view = mount(
      <SheetPage
        title="New job"
        titleEnd="Draft saved"
        action={{ label: "Close", onPress: vi.fn() }}
        footer={<Badge>{"Send job"}</Badge>}
        bottomInset={34}
      >
        <Badge>{ROWS}</Badge>
      </SheetPage>,
    );

    expect(lines(view.host)).toEqual(["New job", "Draft saved", "Close", ROWS, "Send job"]);
    view.done();
  });

  // Spec: agent-os/specs/2026-12-23-1435-phone-new-job-short (B379), "Building blocks".
  it("Given `SheetPage` with a footer, then the footer comes after the rows; given `titleEnd`, then it is beside the title and not part of the heading", () => {
    const view = mount(
      <SheetPage
        title="New job"
        titleEnd="Draft saved"
        footer={<Badge>{"Send job"}</Badge>}
        bottomInset={34}
      >
        <Badge>{ROWS}</Badge>
      </SheetPage>,
    );

    const heading = view.one("heading");

    expect(lines(view.host)).toEqual(["New job", "Draft saved", ROWS, "Send job"]);
    expect(readAloud(heading)).toBe("New job");
    view.done();
  });
});
