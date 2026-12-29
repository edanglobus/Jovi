// Spec: agent-os/specs/2026-12-28-1400-servlex-look ("Getting around the web", B950)
// Design: design/v4/servlex-look/14-web.webp and 19-compare-phone-and-browser.webp.
// The shell in happy-dom with the new look on and off. No network: getApi is a fake.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { loadNewJob } from "../new-job";
import { PageHeader } from "../ui";
import { AppShell } from ".";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const OWNER = [
  "job.view_all",
  "job.create",
  "customer.view",
  "balance.view_all",
  "analytics.view_all",
  "team.manage",
  "business.manage",
];
vi.mock("../../config", () => ({ getConfig: () => ({}) }));
vi.mock("../../api", () => ({
  getApi: () => ({
    call: async () => ({ ok: false, error: { code: "internal", message: "internal" } }),
  }),
}));
vi.mock("../auth", () => ({
  useBusinesses: () => ({ [A]: OWNER }),
  useUserId: () => "user-1",
  getWebAuth: () => ({ liveJobs: undefined }),
}));

const WIDE = window.innerWidth;
let host: HTMLElement;
let root: Root;
beforeAll(loadNewJob);
beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  window.innerWidth = WIDE;
});

const settle = () =>
  act(async () => {
    await new Promise((done) => setTimeout(done, 0));
  });

async function mount(
  pathname: string,
  { width = 1280, isNewLook = true, actions = OWNER, client = new QueryClient() } = {},
) {
  window.innerWidth = width;
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <AppShell
          pathname={pathname}
          businesses={{ [A]: actions } as never}
          account={{ logOut: () => undefined, failed: false }}
          isNewLook={isNewLook}
        >
          <PageHeader title="The page" />
        </AppShell>
      </QueryClientProvider>,
    ),
  );
  await settle();
}

const named = (scope: ParentNode | null | undefined, name: string) =>
  [...(scope?.querySelectorAll<HTMLElement>("button, a") ?? [])].filter(
    (one) => one.getAttribute("aria-label") === name || one.textContent?.trim() === name,
  );
const bar = () => document.querySelector('nav[aria-label="Pages"]');
const barWords = () =>
  [...(bar()?.querySelectorAll("a, button") ?? [])].map((one) => one.textContent);
const isBlue = (button: Element | undefined) =>
  button?.classList.contains("bg-action-primary") ?? false;

describe("New job", () => {
  it.each(["/", "/jobs", "/calendar", "/customers", "/money", "/insights", "/team", "/settings"])(
    "Given the new look on %s, then it is the blue button, once",
    async (path) => {
      await mount(path);
      const buttons = named(document, "New job");
      expect(buttons).toHaveLength(1);
      expect(isBlue(buttons[0])).toBe(true);
    },
  );

  it("Given the look before, then it stays gray on Money", async () => {
    await mount("/money", { isNewLook: false });
    expect(isBlue(named(document, "New job")[0])).toBe(false);
  });
});

describe("the menu", () => {
  const items = () => [
    ...document.querySelectorAll<HTMLElement>('nav[aria-label="Main"] a[href]:not([href*=":"])'),
  ];
  /** The pages by the box they stand in. */
  const groups = () => {
    const boxes = new Map<Element | null, string[]>();
    for (const one of items()) {
      const box = one.parentElement;
      boxes.set(box, [...(boxes.get(box) ?? []), one.textContent?.trim() ?? ""]);
    }
    return [...boxes.values()];
  };

  it("Given the new look, then its pages stand in three groups, and the open one is blue", async () => {
    await mount("/money");
    expect(groups().slice(0, 3)).toEqual([
      ["Today", "Calendar", "Jobs", "Customers"],
      ["Money", "Insights"],
      ["Team"],
    ]);
    const blue = items().filter((one) => one.classList.contains("look:text-text-link"));
    expect(blue.map((one) => one.textContent?.trim())).toEqual(["Money"]);
  });

  it("Given the look before, then they are one list in the order before", async () => {
    await mount("/money", { isNewLook: false });
    expect(groups()[0]?.slice(0, 5)).toEqual(["Today", "Calendar", "Jobs", "Money", "Insights"]);
  });
});

describe("a phone's window", () => {
  it("Given the owner, then the bar has Today, Jobs, Money and More with a round New job beside it, and no menu button", async () => {
    await mount("/jobs", { width: 390 });

    expect(barWords()).toEqual(["Today", "Jobs", "Money", "More"]);
    expect(named(document, "New job")).toHaveLength(1);
    expect(named(document.querySelector("main"), "New job")).toHaveLength(0);
    expect(named(document, "Open menu")).toHaveLength(0);
    // The bell stands beside the title, with no line of its own.
    expect(named(document, "Notifications")).toHaveLength(1);
    expect(named(document.querySelector("main header"), "Notifications")).toHaveLength(1);
    expect(named(bar(), "Jobs")[0]?.getAttribute("aria-current")).toBe("page");
    expect(named(bar(), "Today")[0]?.getAttribute("aria-current")).toBeNull();
    // The end of the page is never under the bar.
    expect(document.querySelector("main")?.style.paddingBlockEnd).toContain("92px");
  });

  it("Given a page that is only under More, then More is blue", async () => {
    await mount("/team", { width: 390 });
    expect(named(bar(), "More")[0]?.className).toContain("text-text-link");
    expect(named(bar(), "More")[0]?.getAttribute("aria-current")).toBe("true");
    await mount("/money", { width: 390 });
    expect(named(bar(), "More")[0]?.className).not.toContain("text-text-link");
  });

  it("Given a press on More, then the whole menu opens", async () => {
    await mount("/", { width: 390 });
    act(() => named(bar(), "More")[0]?.click());
    await settle();
    const menu = document.querySelector('nav[aria-label="Main"]');
    for (const name of ["Calendar", "Customers", "Insights", "Team", "Settings"]) {
      expect(named(menu, name), name).toHaveLength(1);
    }
  });

  it("Given a press on the round button, then New job opens", async () => {
    await mount("/", { width: 390 });
    act(() => named(document, "New job")[0]?.click());
    await settle();
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
  });

  it("Given a person who may not add a job, then there is no round button", async () => {
    await mount("/", { width: 390, actions: ["job.view_all"] });
    expect(barWords()).toEqual(["Today", "Jobs", "More"]);
    expect(named(document, "New job")).toHaveLength(0);
  });

  it("Given the look before, or a wide window, then there is no bar", async () => {
    await mount("/", { width: 390, isNewLook: false });
    expect(bar()).toBeNull();
    expect(named(document, "Open menu")).toHaveLength(1);
    await mount("/", { width: 1280 });
    expect(bar()).toBeNull();
  });
});

// The whole window on the web (B952).
describe("The new look in a wide window", () => {
  const widest = () => host.querySelector<HTMLElement>("main > :last-child")?.style.maxInlineSize;

  it("Given a wide window, then the page has all of it; the look before, or a phone, keeps its width", async () => {
    await mount("/", { width: 1909 });
    expect(widest()).toBe("none");
    await mount("/", { width: 1909, isNewLook: false });
    expect(widest()).toBe("1200px");
    await mount("/", { width: 390 });
    expect(widest()).toBe("1200px");
  });
});
