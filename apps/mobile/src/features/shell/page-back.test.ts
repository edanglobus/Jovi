// Spec: agent-os/specs/2026-12-27-0200-phone-getting-around (B820), "One way back".
import { describe, expect, it } from "vitest";
import { nameBehind, type Place } from "./page-back";

const HERE = "here";
type Route = { key: string; name: string; state?: Partial<Place> };
const at = (routes: Route[], index = routes.length - 1): Place => ({ routes, index });
const page = (name: string, key = HERE): Route => ({ key, name });
const tabs = (open?: number): Route => ({
  key: "tabs",
  name: "(tabs)",
  ...(open !== undefined && {
    state: { index: open, routes: ["today", "jobs", "money", "me"].map((id) => page(id, id)) },
  }),
});

describe("The name of the page behind", () => {
  it.each([
    [0, "Today"],
    [1, "Jobs"],
    [2, "Money"],
    [3, "Settings"],
  ])("Given a page opened from tab %i, then it is %s", (tab, name) => {
    expect(nameBehind(HERE, [at([tabs(tab), page("help")])])).toBe(name);
  });

  it("Given the app's own route around every page, as Expo Router has it, then it is the tab", () => {
    const app = at([tabs(3), page("help")]);
    const root = at([{ key: "root", name: "__root", state: app }]);

    expect(nameBehind(HERE, [app, root])).toBe("Settings");
  });

  it("Given tabs that opened no other tab yet, then it is Today", () => {
    expect(nameBehind(HERE, [at([tabs(), page("help")])])).toBe("Today");
  });

  it.each([
    ["history/index", "History"],
    ["settle-ups/index", "Settle-ups"],
    ["settle-ups/mine", "My settle-ups"],
    ["customers/index", "Customers"],
    ["business/[businessId]/index", "Business"],
    ["insights/index", "Insights"],
    ["(tabs)/calendar", "Calendar"],
  ])("Given a page opened from %s, then it is %s", (from, name) => {
    const stack = at([tabs(2), page(from, "from"), page("past-job/[jobId]")]);

    expect(nameBehind(HERE, [stack])).toBe(name);
  });

  it("Given a page opened from one named by what it holds, then it is Back", () => {
    const stack = at([tabs(1), page("owner-job/[jobId]", "job"), page("past-job/[jobId]")]);

    expect(nameBehind(HERE, [stack])).toBe("Back");
  });

  it("Given another page opened over this one, then the name stays", () => {
    const stack = at([tabs(3), page("help"), page("calendar", "over")]);

    expect(nameBehind(HERE, [stack])).toBe("Settings");
  });

  it("Given the first page of its own stack, then it is the page that stack was opened from", () => {
    const own = at([page("index")]);
    const root = at([tabs(3), { key: "bell", name: "notifications", state: own }]);

    expect(nameBehind(HERE, [own, root])).toBe("Settings");
  });

  it("Given the second page of its own stack, then it is the first one's name", () => {
    const own = at([page("index", "list"), page("settings")]);
    const root = at([tabs(0), { key: "bell", name: "notifications", state: own }]);

    expect(nameBehind(HERE, [own, root])).toBe("Notifications");
  });

  it("Given a page opened from a stack, then it is the name of the page open in it", () => {
    const list = { key: "bell", name: "notifications", state: at([page("index", "list")]) };

    expect(nameBehind(HERE, [at([tabs(0), list, page("past-job/[jobId]")])])).toBe("Notifications");
  });

  it("Given nothing behind the page, then there is no name", () => {
    expect(nameBehind(HERE, [at([page("help")])])).toBeNull();
    expect(nameBehind(HERE, [at([page("index")]), at([page("notifications", "bell")])])).toBeNull();
  });
});

describe("The page names", () => {
  // The app has no @types/node, so type just the call we use.
  const fs = (
    globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }
  ).process.getBuiltinModule("node:fs") as { existsSync(path: URL): boolean };

  it("Given every page with a name, then its route exists", async () => {
    const { pageNames } = await import("./page-back");
    const gone = Object.keys(pageNames).filter((name) =>
      ["", "/index"].every(
        (end) => !fs.existsSync(new URL(`../../app/${name}${end}.tsx`, import.meta.url)),
      ),
    );

    expect(gone).toEqual([]);
  });
});
