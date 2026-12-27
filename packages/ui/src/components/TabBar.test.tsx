// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-23-0038-phone-shell-v4 (Tab bar). Looks, sizes, touches beside the bar
// and the pill's motion: visual/phone-shell.spec.ts.
import { describe, expect, it, vi } from "vitest";
import { mount, press, readAloud } from "../../testing/phone";
import { TabBar, tabBarRoom } from "../index";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));

const items = [
  { id: "today", label: "Today", icon: "home" },
  { id: "jobs", label: "Jobs", icon: "briefcase" },
  { id: "money", label: "Money", icon: "wallet" },
  { id: "me", label: "Me", icon: "user" },
] as const;
const GLYPHS = ["house", "briefcase", "wallet", "user"];

function open(parts: Partial<React.ComponentProps<typeof TabBar>> = {}) {
  const onSelect = vi.fn();
  const view = mount(
    <TabBar items={items} active="today" onSelect={onSelect} bottomInset={34} {...parts} />,
  );
  return { view, onSelect, tabs: () => view.all("tab") };
}

describe("@jovi/ui TabBar", () => {
  it("Given four items, then each shows its icon and label, and the icon is hidden from screen readers", () => {
    const { view, tabs } = open();

    const icons = tabs().map((tab, index) => tab.querySelector(`.lucide-${GLYPHS[index]}`));

    expect(tabs().map((tab) => tab.textContent)).toEqual(["Today", "Jobs", "Money", "Me"]);
    expect(tabs().map(readAloud)).toEqual(["Today", "Jobs", "Money", "Me"]);
    for (const icon of icons) expect(icon?.closest('[aria-hidden="true"]')).toBeTruthy();
    view.done();
  });

  it("Given the active tab, then it is the only one announced as selected", () => {
    const { view, tabs } = open({ active: "money" });

    const selected = tabs().map((tab) => tab.getAttribute("aria-selected"));

    expect(selected).toEqual(["false", "false", "true", "false"]);
    expect(view.one("tablist").querySelectorAll('[role="tab"]')).toHaveLength(4);
    view.done();
  });

  it("Given another tab is pressed, then onSelect runs once with its id", () => {
    const { view, onSelect, tabs } = open();

    press(tabs()[2] as HTMLElement);

    expect(onSelect.mock.calls).toEqual([["money"]]);
    view.done();
  });

  it("Given an action, then its button is read by its label, is not one of the tabs, and a press runs it once", () => {
    const onPress = vi.fn();
    const { view, onSelect } = open({ action: { label: "New job", icon: "plus", onPress } });
    const button = view.one("button");

    press(button);

    expect(readAloud(button)).toBe("New job");
    expect(button.querySelector(".lucide-plus")?.closest('[aria-hidden="true"]')).toBeTruthy();
    expect(view.one("tablist").contains(button)).toBe(false);
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(onSelect).not.toHaveBeenCalled();
    view.done();
  });

  it("Given a count on a tab, then its number shows, the tab is read by the count's words, and from ten it is 9+", () => {
    const withCount = (value: number) =>
      items.map((item) =>
        item.id === "jobs" ? { ...item, count: { value, words: `Jobs, ${value} need you` } } : item,
      );
    const two = open({ items: withCount(2) });
    const twelve = open({ items: withCount(12) });

    expect(two.tabs().map((tab) => tab.textContent)).toEqual(["Today", "2Jobs", "Money", "Me"]);
    expect(two.tabs().map(readAloud)).toEqual(["Today", "Jobs, 2 need you", "Money", "Me"]);
    expect(twelve.tabs()[1]?.textContent).toBe("9+Jobs");
    two.view.done();
    twelve.view.done();
  });

  it("Given no action, then no button is drawn", () => {
    const { view, tabs } = open();

    const buttons = view.all("button");

    expect(tabs()).toHaveLength(4);
    expect(buttons).toEqual([]);
    view.done();
  });

  it("Given a bottom inset, then tabBarRoom is the distance from the screen's end to the bar's top", () => {
    const rooms = [34, 12, 0].map(tabBarRoom);

    // The bar is 64 high and stands at least 12 above the end.
    expect(rooms).toEqual([98, 76, 76]);
  });
});
