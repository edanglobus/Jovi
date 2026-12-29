// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-28-1400-servlex-look (The job page; B905): the side panel in the new look. Gray
// cards under small titles, tabs under the calls, and what every tab needs to see above them.
import { act, type ReactElement, useState } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import {
  ClosedCard,
  Drawer,
  DrawerFacts,
  DrawerHistory,
  DrawerOpenRow,
  DrawerPaper,
  DrawerPapers,
  DrawerSection,
} from "./index";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let done: () => unknown = () => null;
afterEach(() => {
  done();
});
function mount(node: ReactElement) {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  act(() => root.render(node));
  done = () => {
    act(() => root.unmount());
    host.remove();
  };
}
const panel = () => document.querySelector<HTMLElement>("[data-drawer]") as HTMLElement;
const tab = (name: string) =>
  [...panel().querySelectorAll<HTMLElement>('[role="tab"]')].find(
    (one) => one.textContent === name,
  ) as HTMLElement;
const card = (inside: string) =>
  [...panel().querySelectorAll<HTMLElement>("[data-card]")].find((one) =>
    one.textContent?.includes(inside),
  );

function Job() {
  const [open, setOpen] = useState("job");
  return (
    <Drawer
      open
      title="Grace Kim"
      closeLabel="Close"
      isGrouped
      tabs={{
        label: "What to show",
        value: open,
        onValueChange: setOpen,
        items: [
          { value: "job", label: "Job", content: <input aria-label="Note" /> },
          { value: "money", label: "Money", content: <p>$320</p> },
        ],
      }}
    >
      <p>Couldn't send it</p>
    </Drawer>
  );
}

describe("a Drawer in the new look", () => {
  it("Given tabs, then one shows at a time, the notice stays over all of them, and what was typed in the other is kept", async () => {
    mount(<Job />);
    const list = panel().querySelector('[role="tablist"]');
    const field = panel().querySelector("input") as HTMLInputElement;
    field.value = "Side gate";
    expect(list?.getAttribute("aria-label")).toBe("What to show");
    expect(tab("Job").getAttribute("aria-selected")).toBe("true");

    act(() => tab("Money").click());
    // It hides the old one a frame later.
    await act(async () => new Promise((resolve) => setTimeout(resolve, 50)));

    const shown = [...panel().querySelectorAll('[role="tabpanel"]')].filter(
      (one) => !one.hasAttribute("hidden"),
    );
    expect(shown.map((one) => one.textContent)).toEqual(["$320"]);
    expect(panel().textContent).toContain("Couldn't send it");
    expect(panel().querySelector("input")?.value).toBe("Side gate");
  });

  it("Given sections, then each is a gray card under its title; a bare one has no card, and one with nothing in it is not seen", () => {
    mount(
      <Drawer open title="Grace Kim" closeLabel="Close" isGrouped>
        <DrawerSection title="Papers">Invoice 230</DrawerSection>
        <DrawerSection isBare>Job closed</DrawerSection>
        <DrawerPapers>{null}</DrawerPapers>
      </Drawer>,
    );
    expect(card("Invoice 230")?.textContent).toBe("Invoice 230");
    expect(card("Job closed")).toBeUndefined();
    const empty = [...panel().querySelectorAll("[data-card]")].find((one) => !one.textContent);
    expect(empty?.className).toContain("empty:hidden");
  });

  it("Given facts, then the label and the value stand in one row, with what can be pressed at the end", () => {
    mount(
      <Drawer open title="Grace Kim" closeLabel="Close" isGrouped>
        <DrawerSection>
          <DrawerFacts
            items={[{ label: "Tech", value: "Dana", end: <button type="button">Change</button> }]}
          />
        </DrawerSection>
      </Drawer>,
    );
    const row = panel().querySelector("dl > div");
    expect(row?.className).toContain("justify-between");
    expect(row?.querySelector("dd button")?.textContent).toBe("Change");
  });

  it("Given the look of today, then sections keep their line and have no card", () => {
    mount(
      <Drawer open title="Grace Kim" closeLabel="Close">
        <DrawerSection title="Papers">
          <DrawerPaper title="Invoice">230</DrawerPaper>
        </DrawerSection>
      </Drawer>,
    );
    expect(panel().querySelector("[data-card]")).toBeNull();
    expect(panel().querySelector("section")?.className).toContain("border-b");
  });

  it("Given History, then each step is a list item with its words and time, its dot not read aloud", () => {
    mount(
      <DrawerHistory
        events={[{ key: "1", title: "Dana arrived", time: "1:04 PM", color: "arrived" }]}
      />,
    );
    const item = document.querySelector("ol > li");
    expect(item?.textContent?.replace(/\s+/g, " ").trim()).toBe("Dana arrived 1:04 PM");
    expect(item?.querySelector('[aria-hidden="true"]')?.className).toContain("bg-step-arrived");
  });

  it("Given a closed job, then what came in is said as news, with every line under it", () => {
    mount(
      <ClosedCard
        title="$160.00"
        line="came in. The job is closed."
        notes={["You give the business $4.00."]}
      />,
    );
    const news = document.querySelector('[role="status"]');
    expect(news?.textContent?.replace(/\s+/g, " ").trim()).toBe(
      "$160.00 came in. The job is closed. You give the business $4.00.",
    );
  });
});

it("Given a part of a step and a job in it (B915), then both are in the step's color, and the row lights up on the gray card", () => {
  mount(
    <Drawer open title="Riverside Bank" closeLabel="Close" isGrouped>
      <DrawerSection title="Coming up" titleStep="accepted">
        <ul>
          <DrawerOpenRow
            title="Rekey"
            line="Dec 30"
            step={{ color: "late", words: "25 min late" }}
            onOpen={() => undefined}
          />
        </ul>
      </DrawerSection>
    </Drawer>,
  );
  expect(panel().querySelector("h3")?.className).toContain("text-step-accepted-text");
  const word = [...panel().querySelectorAll("span")].find((one) => one.className.includes("step-"));
  expect(word?.textContent).toBe("25 min late");
  expect(word?.className).toContain("text-step-late-text");
  expect(card("Rekey")?.querySelector("button")?.className).toContain("hover:bg-bg-selected");
});
