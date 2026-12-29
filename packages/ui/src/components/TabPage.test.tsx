// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-23-0038-phone-shell-v4 (Tab page). Looks: visual/phone-shell.spec.ts.
import { act, Fragment } from "react";
import { describe, expect, it, vi } from "vitest";
import { mount, press, readAloud } from "../../testing/phone";
import { Badge, Button, FormNote, Logo, PageFooter, TabPage } from "../index";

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
  // Spec: agent-os/specs/2026-12-28-1400-servlex-look (B902)
  it("Given something across from the way back, then it is read after it and before the title", () => {
    const view = mount(
      <TabPage
        title="Nina Patel"
        topInset={0}
        back={{ label: "Jobs", onPress: vi.fn() }}
        backEnd={<Badge>#5101</Badge>}
        subtitle="Chris is 25 min late"
        isSubtitleLate
      >
        <Badge>{ROWS}</Badge>
      </TabPage>,
    );
    expect(lines(view.host).slice(0, 4)).toEqual([
      "Jobs",
      "#5101",
      "Nina Patel",
      "Chris is 25 min late",
    ]);
    view.done();
  });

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

  it("Given a page that starts with a field, then its title is not drawn and the way back stays", () => {
    const view = mount(
      <TabPage title="Find" isTitleHidden topInset={0} back={{ label: "Today", onPress: vi.fn() }}>
        {null}
      </TabPage>,
    );
    expect(view.host.textContent).toBe("Today");
    view.done();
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

  // Spec: agent-os/specs/2026-12-28-1400-servlex-look (B899)
  it("Given a line over the title, then it is read before it", () => {
    const view = mount(
      <TabPage title="Today" over="Monday, December 28" topInset={59}>
        <Badge>{ROWS}</Badge>
      </TabPage>,
    );

    expect(lines(view.host).slice(0, 2)).toEqual(["Monday, December 28", "Today"]);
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

  // Spec 2026-12-28-1000-full-page-backgrounds, as all below up to the steps.
  it("Given a background, then it fills the page behind everything, silent and without touches", () => {
    const view = mount(
      <TabPage
        title="Today"
        topInset={59}
        background={{ picture: <Badge>Street</Badge>, top: "#A8C6FF" }}
      >
        <Badge>{ROWS}</Badge>
      </TabPage>,
    );
    const hidden = [...view.host.querySelectorAll<HTMLElement>('[aria-hidden="true"]')];
    const picture = hidden.find((one) => one.textContent === "Street") as HTMLElement;

    const { position, pointerEvents } = getComputedStyle(picture);

    expect([position, pointerEvents]).toEqual(["absolute", "none"]);
    expect(picture.parentElement?.firstElementChild).toBe(picture);
    expect(readAloud(view.host)).not.toContain("Street");
    view.done();
  });

  it("Given content that takes the title, then the title is where the content puts it, once", () => {
    const view = mount(
      <TabPage title="Jobs" topInset={59}>
        {({ title }) => (
          <>
            <Badge>First</Badge>
            {title}
          </>
        )}
      </TabPage>,
    );

    expect(lines(view.host)).toEqual(["First", "Jobs"]);
    view.done();
  });

  it("Given it scrolls, then at the top there is no bar, on the way only the clock has a back, and with the title gone a bar has the short name and the button", () => {
    let scroll: (y: number) => void = () => undefined;
    const view = mount(
      <TabPage
        title="Good evening, Sam"
        shortTitle="Today"
        topInset={59}
        end={<Button>{SAVED}</Button>}
      >
        {({ title, onScroll }) => {
          scroll = (y) =>
            onScroll({ nativeEvent: { contentOffset: { x: 0, y } } } as Parameters<
              typeof onScroll
            >[0]);
          return title;
        }}
      </TabPage>,
    );
    const at = (y: number) => {
      act(() => scroll(y));
      return { lines: lines(view.host), buttons: view.all("button").length };
    };
    const top = { lines: ["Good evening, Sam", SAVED], buttons: 1 };
    const bar = { lines: ["Today", SAVED, "Good evening, Sam", SAVED], buttons: 2 };

    expect([at(0), at(10), at(200), at(0)]).toEqual([top, top, bar, top]);
    expect(view.all("heading").map(readAloud)).toEqual(["Good evening, Sam"]);
    view.done();
  });

  it("Given the bar has the button, then the one in the list is not read out too, and a new list starts with no bar", () => {
    let scrollDown = () => undefined as void;
    const page = (list: string) => (
      <TabPage title="Jobs" topInset={59} end={<Button>{SAVED}</Button>}>
        {({ title, onScroll }) => {
          scrollDown = () =>
            onScroll({ nativeEvent: { contentOffset: { x: 0, y: 200 } } } as Parameters<
              typeof onScroll
            >[0]);
          return <Fragment key={list}>{title}</Fragment>;
        }}
      </TabPage>
    );
    const view = mount(page("empty"));
    const read = () =>
      view.all("button").filter((button) => button.closest('[aria-hidden="true"]') === null).length;

    act(() => scrollDown());
    const scrolled = { all: view.all("button").length, read: read() };
    view.show(page("jobs"));

    expect(scrolled).toEqual({ all: 2, read: 1 });
    expect({ all: view.all("button").length, read: read() }).toEqual({ all: 1, read: 1 });
    view.done();
  });

  it("Given words with no card, then they get a back over a background, and none on Clean", () => {
    const backOf = (background?: { picture: null; top: string }) => {
      const view = mount(
        <TabPage title="Money" topInset={59} background={background}>
          {() => <FormNote>Nothing here</FormNote>}
        </TabPage>,
      );
      const note = [...view.host.querySelectorAll<HTMLElement>('[dir="auto"]')].at(-1);
      const { backgroundColor } = getComputedStyle(note as HTMLElement);
      view.done();
      return backgroundColor;
    };

    expect(backOf({ picture: null, top: "#A8C6FF" })).toMatch(
      /^(#FFFFFF|rgba?\(255, 255, 255(, 1(\.00)?)?\))$/i,
    );
    expect(backOf()).toMatch(/^(|transparent|rgba\(0, 0, 0, 0(\.00)?\))$/);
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
