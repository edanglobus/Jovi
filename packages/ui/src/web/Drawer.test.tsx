// @vitest-environment happy-dom
// B343: the web Drawer (Base UI Dialog at the inline end). Escape, focus trap and return focus
// run in a real browser (visual/keys.spec.ts).
// B374 (agent-os/specs/2026-12-23-0011-web-side-panel-job, The shared panel). Assumed markup: the
// panel is named by its title (`aria-labelledby`); its buttons sit in a `<footer>`; the dimmed page
// is `SCRIM`; widths are read from `matchMedia`, as DataTable does.
import { act, type ComponentProps, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  Button,
  DRAWER_ROOM,
  Drawer,
  DrawerActions,
  DrawerOpenRow,
  DrawerPaper,
  DrawerPapers,
  DrawerStats,
} from "./index";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** What a failed test left open, so the next one starts on an empty page. */
const open = new Set<() => void>();
afterEach(() => {
  for (const done of open) done();
});

function mount(node: React.ReactElement) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  act(() => root.render(node));
  const done = () => {
    open.delete(done);
    act(() => root.unmount());
    host.remove();
  };
  open.add(done);
  return { done };
}

const drawer = (onOpenChange = vi.fn()) => (
  <Drawer
    open
    onOpenChange={onOpenChange}
    title="Job #1042"
    eyebrow="In progress"
    closeLabel="Close"
    footer={<Button>Close the job</Button>}
  >
    <p>Sarah Miller</p>
  </Drawer>
);

describe("@jovi/ui/web Drawer", () => {
  it('Given open, title and eyebrow, then a modal role="dialog" named by the title sits at the inline end, 560 px wide, with a close button named closeLabel, the body and the footer', () => {
    const view = mount(drawer());
    const panel = document.querySelector<HTMLElement>('[role="dialog"]');
    const titleId = panel?.getAttribute("aria-labelledby");
    expect(titleId ? document.getElementById(titleId)?.textContent : null).toBe("Job #1042");
    expect(panel?.getAttribute("aria-modal")).toBe("true");
    expect(panel?.className).toContain("end-0");
    expect(panel?.className).toContain("w-[560px]");
    expect(panel?.textContent).toContain("In progress");
    expect(panel?.textContent).toContain("Sarah Miller");
    expect(panel?.textContent).toContain("Close the job");
    expect(panel?.querySelector('button[aria-label="Close"]')).not.toBeNull();
    view.done();
  });

  it("Given a click on the close button, then onOpenChange gets false", () => {
    const onOpenChange = vi.fn();
    const view = mount(drawer(onOpenChange));
    act(() => document.querySelector<HTMLElement>('button[aria-label="Close"]')?.click());
    expect(onOpenChange.mock.calls[0]?.[0]).toBe(false);
    view.done();
  });
});

type Props = Partial<ComponentProps<typeof Drawer>>;

/** happy-dom answers matchMedia from this width, and tells listeners when it changes. */
function setWindowWidth(width: number) {
  const { happyDOM } = window as unknown as {
    happyDOM: { setViewport: (size: { width: number }) => void };
  };
  act(() => {
    // happy-dom misses the first change of a query that already matched; a resize syncs it.
    window.dispatchEvent(new Event("resize"));
    happyDOM.setViewport({ width });
  });
}

const words = (one: Element | null | undefined) =>
  one?.textContent?.replace(/\s+/g, " ").trim() ?? "";
const panel = () =>
  [...document.querySelectorAll<HTMLElement>("[aria-labelledby]")].find(
    (one) =>
      words(document.getElementById(one.getAttribute("aria-labelledby") ?? "")) === "Kevin Brooks",
  );
const dimmed = () => document.querySelector<HTMLElement>('[class*="bg-text-primary/40"]');
const footer = () => panel()?.querySelector("footer") ?? null;
const footerButtons = () => [...(footer()?.querySelectorAll("button") ?? [])].map(words);
const buttonNamed = (name: string) =>
  [...document.querySelectorAll<HTMLElement>("button, a")].find((one) => words(one) === name);

/** A real press sends all of these; a click alone would not close anything. */
async function pressOn(target: Element | null | undefined) {
  if (!target) throw new Error("nothing to press");
  await act(async () => {
    const init = { bubbles: true, cancelable: true, button: 0 };
    target.dispatchEvent(new PointerEvent("pointerdown", { ...init, pointerType: "mouse" }));
    target.dispatchEvent(new MouseEvent("mousedown", init));
    target.dispatchEvent(new PointerEvent("pointerup", { ...init, pointerType: "mouse" }));
    target.dispatchEvent(new MouseEvent("mouseup", init));
    target.dispatchEvent(new MouseEvent("click", init));
  });
}

async function mountPanel(props: Props) {
  const onOpenChange = vi.fn();
  const page = document.createElement("button");
  document.body.append(page);
  const view = mount(
    <Drawer open onOpenChange={onOpenChange} title="Kevin Brooks" closeLabel="Close" {...props}>
      <p>The long body</p>
    </Drawer>,
  );
  // The outside press is listened to only after the open one is over.
  await act(async () => {
    await new Promise((done) => setTimeout(done, 20));
  });
  return {
    onOpenChange,
    page,
    done: () => {
      view.done();
      page.remove();
    },
  };
}

const sendTo2 = { label: "Send to 2 free techs", onSelect: vi.fn() };
const cancelJob = { label: "Cancel job", onSelect: vi.fn(), destructive: true };
const editJob = { label: "Edit job", onSelect: vi.fn() };

describe("@jovi/ui/web Drawer: the shared panel (B374)", () => {
  beforeEach(() => {
    setWindowWidth(1440);
    vi.clearAllMocks();
  });
  afterEach(() => setWindowWidth(1024));

  it("Given a Drawer, then it is 560 px wide, and its head and footer are outside the part that scrolls", async () => {
    const view = await mountPanel({ footer: <Button>Save</Button> });

    const scrolls = panel()?.querySelector('[class*="overflow-y-auto"]');
    const title = panel()?.querySelector("h2");

    expect(panel()?.className).toContain("w-[560px]");
    expect(words(scrolls)).toBe("The long body");
    expect(words(title)).toBe("Kevin Brooks");
    expect(footerButtons()).toEqual(["Save"]);
    view.done();
  });

  // B416, moved from the owner web's old drawer (B470).
  it("Given a footer, then its buttons may wrap on a phone", async () => {
    const view = await mountPanel({ footer: <Button>Save</Button> });

    expect(panel()?.querySelector("footer")?.className).toContain("flex-wrap");
    view.done();
  });

  it("Given `modal` false and a page 1200 px or wider, then there is no dimmed page and no `aria-modal`, and a press outside does not close it", async () => {
    setWindowWidth(1200);
    const view = await mountPanel({ modal: false });

    const seen = { dimmed: dimmed(), modal: panel()?.hasAttribute("aria-modal") };
    await pressOn(view.page);

    expect(seen).toEqual({ dimmed: null, modal: false });
    expect(view.onOpenChange).not.toHaveBeenCalled();
    expect(DRAWER_ROOM).toContain("560px");
    expect(DRAWER_ROOM).toContain("1200px");
    view.done();
  });

  it("Given `modal` false and a page under 1200 px, then the page behind is dimmed, it is `aria-modal`, and a press on the dimmed page closes it", async () => {
    const view = await mountPanel({ modal: false });
    const beside = dimmed();
    setWindowWidth(1199);
    const under = { dimmed: dimmed() !== null, modal: panel()?.getAttribute("aria-modal") };

    await pressOn(dimmed());

    expect(beside).toBeNull();
    expect(under).toEqual({ dimmed: true, modal: "true" });
    expect(view.onOpenChange.mock.calls.map(([next]) => next)).toEqual([false]);
    view.done();
  });

  it("Given `modal` true at any width, when the dimmed page is pressed, then the panel stays open", async () => {
    for (const width of [1440, 1199, 599]) {
      setWindowWidth(width);
      const view = await mountPanel({ modal: true });

      const scrim = dimmed();
      await pressOn(scrim);

      expect(scrim, `${width}`).not.toBeNull();
      expect(panel()?.getAttribute("aria-modal")).toBe("true");
      expect(view.onOpenChange, `${width}`).not.toHaveBeenCalled();
      view.done();
    }
  });

  it("Given `back`, then the link with its label is above the title and calls `onBack`", async () => {
    const onBack = vi.fn();
    const view = await mountPanel({ back: { label: "Omar Haddad", onBack } });

    const link = buttonNamed("Omar Haddad");
    const title = panel()?.querySelector("h2") as Element;
    act(() => link?.click());

    expect(link).toBeDefined();
    expect(
      (link as Element).compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(view.onOpenChange).not.toHaveBeenCalled();
    view.done();
  });

  // Spec: agent-os/specs/2026-12-27-0140-web-getting-around (Customers table and job panel).
  it("Given `back` with `here`, then it is a trail: the link, a slash not read aloud, and the page this is", async () => {
    const onBack = vi.fn();
    const view = await mountPanel({ back: { label: "Peter Lang", here: "Job #1005", onBack } });

    const link = buttonNamed("Peter Lang");
    const trail = link?.parentElement;
    act(() => link?.click());

    expect(words(trail)).toBe("Peter Lang / Job #1005");
    expect(words(trail?.querySelector('[aria-hidden="true"]'))).toBe("/");
    expect(link?.querySelector("svg")).toBeNull();
    expect(onBack).toHaveBeenCalledTimes(1);
    view.done();
  });

  it("Given a destructive action, then its words are red and the others' are not", async () => {
    const view = await mountPanel({ main: sendTo2, actions: [cancelJob, editJob] });

    const red = [...(panel()?.querySelectorAll("footer button") ?? [])]
      .filter((one) => one.classList.contains("text-status-danger"))
      .map(words);

    expect(red).toEqual(["Cancel job"]);
    expect(buttonNamed("Cancel job")?.className).not.toContain("text-text-link");
    view.done();
  });

  it("Given `main` and `actions`, then `main` is the last button; under 600 px the actions are in the More menu and `main` stays", async () => {
    const view = await mountPanel({
      main: sendTo2,
      actions: [cancelJob, editJob],
      moreLabel: "More",
    });
    const wide = footerButtons();
    setWindowWidth(599);
    const small = footerButtons();

    const more = buttonNamed("More");
    await pressOn(more);
    const items = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')];
    act(() => items.find((one) => words(one) === "Edit job")?.click());
    act(() => buttonNamed("Send to 2 free techs")?.click());

    expect(wide).toEqual(["Cancel job", "Edit job", "Send to 2 free techs"]);
    expect(small).toEqual(["More", "Send to 2 free techs"]);
    expect(items.map(words).sort()).toEqual(["Cancel job", "Edit job"]);
    expect(editJob.onSelect).toHaveBeenCalledTimes(1);
    expect(sendTo2.onSelect).toHaveBeenCalledTimes(1);
    view.done();
  });

  it("Given only `actions` under 600 px, then the last one stays a button and the rest are under More", async () => {
    setWindowWidth(599);
    const view = await mountPanel({ actions: [cancelJob, editJob], moreLabel: "More" });
    const two = footerButtons();
    await pressOn(buttonNamed("More"));
    const items = [...document.querySelectorAll('[role="menuitem"]')].map(words);
    view.done();
    const one = await mountPanel({ actions: [editJob], moreLabel: "More" });

    const alone = footerButtons();

    expect(two).toEqual(["More", "Edit job"]);
    expect(items).toEqual(["Cancel job"]);
    expect(alone).toEqual(["Edit job"]);
    one.done();
  });

  it("Given no footer content, then there is no footer", async () => {
    const seen = [];
    for (const props of [{}, { actions: [] }, { main: sendTo2 }]) {
      const view = await mountPanel(props);
      seen.push(footer() !== null);
      view.done();
    }

    expect(seen).toEqual([false, false, true]);
  });

  it("Given reduced motion, then the panel does not slide", async () => {
    for (const modal of [true, false]) {
      const view = await mountPanel({ modal });

      const classes = panel()?.className ?? "";

      expect(classes).toContain("data-starting-style:translate-x-full");
      expect(classes).toContain("motion-reduce:transition-none");
      view.done();
    }
  });

  it("Given another view opens in its place, then the focus stays there; given it closes, then it goes back to its opener", async () => {
    const opener = document.createElement("button");
    document.body.append(opener);
    const focusAfter = async (next: ReactElement | null, props: Props = {}) => {
      opener.focus();
      const host = document.createElement("div");
      document.body.append(host);
      const root = createRoot(host);
      const panel = (more: Props = {}) => (
        <Drawer open title="Kevin Brooks" closeLabel="Close" {...more}>
          <p>Car key</p>
        </Drawer>
      );
      await act(async () => root.render(panel()));
      if (props.open === false) await act(async () => root.render(panel(props)));
      await act(async () => root.render(next));
      await act(async () => new Promise((done) => setTimeout(done, 50)));
      const at = document.activeElement;
      act(() => root.unmount());
      host.remove();
      return at;
    };

    const form = await focusAfter(<input aria-label="Form" ref={(one) => one?.focus()} />);
    const closed = await focusAfter(null, { open: false });
    opener.remove();

    expect(form?.getAttribute("aria-label")).toBe("Form");
    expect(closed).toBe(opener);
  });
});

// Spec: agent-os/specs/2026-12-23-0040-web-customer-tech-panel (B469, Shared pieces). Assumed props:
// `DrawerStats` takes `items` of `label`, `value` and `positive`; `DrawerOpenRow` takes `title`, `line`,
// `amount`, `badge` (words and tone) and `onOpen`.
describe("@jovi/ui/web Drawer: numbers and job rows (B469)", () => {
  it("Given numbers, then each label is over its value, and only the positive one is green", () => {
    const view = mount(
      <DrawerStats
        items={[
          { label: "Spent with you", value: "$680.00", positive: true },
          { label: "Jobs", value: "4" },
        ]}
      />,
    );

    const green = [...document.querySelectorAll('[class*="text-money-positive"]')].map(words);

    expect(words(document.body)).toMatch(/Spent with you ?\$680\.00 ?Jobs ?4/);
    expect(green).toEqual(["$680.00"]);
    view.done();
  });

  it("Given a row, then the whole row is one button in a list item with its title, line, amount and status; no amount, then none shows", () => {
    const onOpen = vi.fn();
    const badge = { words: "Done", tone: "success" } as const;
    const view = mount(
      <ul>
        <DrawerOpenRow
          title="Lockout"
          line="Dec 17"
          amount="$185.00"
          badge={badge}
          onOpen={onOpen}
        />
        <DrawerOpenRow title="Rekey" line="Dec 18" badge={badge} onOpen={vi.fn()} />
      </ul>,
    );
    const buttons = [...document.querySelectorAll<HTMLElement>("li button")];

    act(() => buttons[0]?.click());

    expect(buttons.map(words)).toEqual([
      expect.stringMatching(/^Lockout ?Dec 17 ?\$185\.00 ?Done$/),
      expect.stringMatching(/^Rekey ?Dec 18 ?Done$/),
    ]);
    expect(onOpen).toHaveBeenCalledTimes(1);
    view.done();
  });
});

// Spec: agent-os/specs/2026-12-23-0045-web-invite-form-panel (packages/ui). Assumed props: `items`, each
// with `icon`, `label` and either `onSelect` or `href` (with `newTab` when it opens beside the page).
describe("@jovi/ui/web Drawer: ways to go on (B479)", () => {
  it("Given ways, then each is one row with an icon, its words and a chevron: a button that is pressed, or a real link; `newTab` opens beside the page with no way back to it", () => {
    const onSelect = vi.fn();
    const view = mount(
      <DrawerActions
        items={[
          { icon: "chat", label: "Open WhatsApp again", href: "https://wa.me/1", newTab: true },
          { icon: "message", label: "Send as a text", href: "sms:+15125550163" },
          { icon: "link", label: "Copy the link", onSelect },
        ]}
      />,
    );
    const rows = [...document.querySelectorAll<HTMLElement>("a, button")];

    act(() => rows[2]?.click());

    expect(
      rows.map((one) => [one.tagName, words(one), one.querySelectorAll("svg").length]),
    ).toEqual([
      ["A", "Open WhatsApp again", 2],
      ["A", "Send as a text", 2],
      ["BUTTON", "Copy the link", 2],
    ]);
    expect(rows.map((one) => one.getAttribute("href"))).toEqual([
      "https://wa.me/1",
      "sms:+15125550163",
      null,
    ]);
    expect(rows.map((one) => one.getAttribute("target"))).toEqual(["_blank", null, null]);
    expect(rows[0]?.getAttribute("rel")).toContain("noopener");
    expect(onSelect).toHaveBeenCalledTimes(1);
    view.done();
  });
});

// Spec: agent-os/specs/2026-12-27-2100-job-pages (E1)
describe("DrawerPapers", () => {
  it("Given papers, then each is a region with its own name", () => {
    mount(
      <DrawerPapers>
        <DrawerPaper title="Estimate" isNew>
          Create estimate
        </DrawerPaper>
        <DrawerPaper title="Invoice">Invoice 1031</DrawerPaper>
      </DrawerPapers>,
    );

    const names = [...document.querySelectorAll("section")].map((one) => [
      one.getAttribute("aria-label"),
      one.textContent,
    ]);
    expect(names).toEqual([
      ["Estimate", "Create estimate"],
      ["Invoice", "Invoice 1031"],
    ]);
  });
});
