// Spec: agent-os/specs/2026-12-23-0038-phone-shell-v4 (Tabs in the app): a press does what Expo
// Router's own bar does. `state`, `emitter` and `navigateToTab` are the props it gives a tab bar.
import { describe, expect, it } from "vitest";
import { pressTab } from "./press-tab";

const routes = ["today", "jobs", "money", "me"].map((name) => ({ name, key: `${name}-key` }));

/** The tabs with one open; `stops`: a screen that calls preventDefault on `tabPress`. */
function fakeTabs(open: string, { stops = false } = {}) {
  const sent: unknown[] = [];
  const opened: string[] = [];
  const bar = {
    state: { index: routes.findIndex((route) => route.name === open), routes },
    emitter: {
      emit(event: { type: "tabPress"; target?: string; canPreventDefault?: true }) {
        sent.push(event);
        return { defaultPrevented: stops };
      },
    },
    navigateToTab: (routeKey: string) => void opened.push(routeKey),
  };
  return { bar, sent, opened };
}
const tabPress = (name: string) => ({
  type: "tabPress",
  target: `${name}-key`,
  canPreventDefault: true,
});

describe("pressTab", () => {
  it("Given another tab, when it is pressed, then `tabPress` is sent and the tab opens", () => {
    const { bar, sent, opened } = fakeTabs("today");

    pressTab(bar, "money");

    expect(sent).toEqual([tabPress("money")]);
    expect(opened).toEqual(["money-key"]);
  });

  it("Given the open tab, when it is pressed, then `tabPress` is sent and nothing opens", () => {
    const { bar, sent, opened } = fakeTabs("money");

    pressTab(bar, "money");

    expect(sent).toEqual([tabPress("money")]);
    expect(opened).toEqual([]);
  });

  it("Given a screen stops `tabPress`, then the tab does not open", () => {
    const { bar, sent, opened } = fakeTabs("today", { stops: true });

    pressTab(bar, "jobs");

    expect(sent).toEqual([tabPress("jobs")]);
    expect(opened).toEqual([]);
  });
});
