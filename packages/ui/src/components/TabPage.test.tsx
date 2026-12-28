// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-23-0038-phone-shell-v4 (Tab page). Looks: visual/phone-shell.spec.ts.
import { act } from "react";
import { Appearance } from "react-native";
import { describe, expect, it, vi } from "vitest";
import { mount, press, readAloud } from "../../testing/phone";
import { Badge, Button, Logo, PageFooter, showLook, TabPage } from "../index";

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
  // Spec: agent-os/specs/2026-12-27-2100-job-pages (A4)
  it("Given a footer, then it stands after the content, with its button", () => {
    const onPress = vi.fn();
    const view = mount(
      <TabPage
        title="Nina Patel"
        topInset={0}
        footer={
          <PageFooter bottomInset={34}>
            <Button onPress={onPress}>Assign</Button>
          </PageFooter>
        }
      >
        <Badge>{ROWS}</Badge>
      </TabPage>,
    );

    press(view.one("button"));

    expect(lines(view.host).slice(-2)).toEqual([ROWS, "Assign"]);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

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

  // B676, spec 2026-12-25-2235-backgrounds-dark-mode.
  it("Given a picture behind the title, then it is silent, takes no touches and comes before the words; the content is after both", () => {
    const view = mount(
      <TabPage
        title="Today"
        topInset={59}
        backdrop={() => ({ picture: <Badge>Street</Badge>, room: 0 })}
      >
        <Badge>{ROWS}</Badge>
      </TabPage>,
    );
    const hidden = [...view.host.querySelectorAll<HTMLElement>('[aria-hidden="true"]')];
    const picture = hidden.find((one) => one.textContent === "Street");

    expect(picture).toBeDefined();
    expect(readAloud(view.host)).not.toContain("Street");
    expect(getComputedStyle(picture as HTMLElement).pointerEvents).toBe("none");
    expect(isBefore(picture as HTMLElement, view.one("heading"))).toBe(true);
    view.done();
  });

  it("Given words not measured yet, then the picture is told so", () => {
    const backdrop = vi.fn(() => ({ picture: null, room: 0 }));

    const view = mount(
      <TabPage title="Today" subtitle="4 jobs" topInset={59} backdrop={backdrop}>
        <Badge>{ROWS}</Badge>
      </TabPage>,
    );

    expect(backdrop).toHaveBeenCalledWith(null);
    view.done();
  });

  // Spec 2026-12-27-1700-after-release-fixes.
  it("Given a picture that stands under the words, then the content starts under it", () => {
    const start = (room: number) => {
      const view = mount(
        <TabPage
          title="Today"
          topInset={59}
          backdrop={() => ({ picture: <Badge>Street</Badge>, room })}
        >
          <Badge>{ROWS}</Badge>
        </TabPage>,
      );
      const titlePart = view.one("heading").parentElement?.parentElement as HTMLElement;
      const { paddingBottom } = getComputedStyle(titlePart);
      view.done();
      return paddingBottom;
    };

    expect([start(0), start(118)]).toEqual(["14px", "118px"]);
  });

  it("Given Clean, then no color is drawn at the top; given Sky, then there is one, but not on a page with a way back", () => {
    const page = (back?: { label: string; onPress: () => void }) => (
      <TabPage title="Money" topInset={59} {...(back ? { back } : {})}>
        <Badge>{ROWS}</Badge>
      </TabPage>
    );
    const view = mount(page());
    // The browser's React Native can't set the phone's own look.
    Object.assign(Appearance, { setColorScheme: () => undefined });
    const fades = () => view.host.querySelectorAll("linearGradient").length;
    const clean = fades();

    act(() => showLook({ look: "light", background: "sky" }));
    const sky = fades();
    view.show(page({ label: "Me", onPress: () => undefined }));
    const withBack = fades();
    act(() => showLook({ look: "light", background: "clean" }));

    expect([clean, sky, withBack]).toEqual([0, 1, 0]);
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
