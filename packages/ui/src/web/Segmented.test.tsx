// @vitest-environment happy-dom
// B342: the web Segmented control (Base UI radio group).
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { Segmented } from "./index";

const options = [
  { value: "day", label: "Day" },
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
] as const;

function mount(node: React.ReactElement) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  act(() => root.render(node));
  return {
    host,
    radios: () => [...host.querySelectorAll<HTMLElement>('[role="radio"]')],
    done: () => {
      act(() => root.unmount());
      host.remove();
    },
  };
}

describe("@jovi/ui/web Segmented", () => {
  it('Given label="Range" and options Day, Week, Month, then a role="radiogroup" named "Range" holds three role="radio" items and the picked one is aria-checked="true"', () => {
    const view = mount(<Segmented label="Range" options={options} value="week" />);
    const group = view.host.querySelector('[role="radiogroup"]');
    expect(group?.getAttribute("aria-label")).toBe("Range");
    const radios = view.radios();
    expect(radios.map((radio) => radio.textContent)).toEqual(["Day", "Week", "Month"]);
    expect(radios.map((radio) => radio.getAttribute("aria-checked"))).toEqual([
      "false",
      "true",
      "false",
    ]);
    view.done();
  });

  it("Given a click on another item, then onValueChange gets its value", () => {
    const onValueChange = vi.fn();
    const view = mount(
      <Segmented
        label="Range"
        options={options}
        defaultValue="day"
        onValueChange={onValueChange}
      />,
    );
    act(() => view.radios()[2]?.click());
    expect(onValueChange).toHaveBeenCalledWith("month");
    view.done();
  });

  it("Given the picked item, then it is white with a 1 px line; the others are text-text-secondary", () => {
    const view = mount(<Segmented label="Range" options={options} value="week" />);
    const [day, week] = view.radios();
    expect(week?.className).toContain("data-checked:bg-bg-surface");
    expect(week?.className).toContain("data-checked:border-border-default");
    expect(day?.className).toContain("text-text-secondary");
    expect(day?.className).toContain("focus-visible:ring-focus-ring");
    expect(view.host.querySelector('[role="radiogroup"]')?.className).toContain("bg-bg-surface");
    view.done();
  });

  it("Given a form field (B321), then its label shows once for the eye, the group keeps the name, and the options share the full width", () => {
    const view = mount(<Segmented field label="How" options={options} value={null} />);
    const group = view.host.querySelector('[role="radiogroup"]');
    const label = [...view.host.querySelectorAll("span")].find((one) => one.textContent === "How");
    expect(group?.getAttribute("aria-label")).toBe("How");
    expect(label?.getAttribute("aria-hidden")).toBe("true");
    expect(group?.className).toContain("w-full");
    for (const radio of view.radios()) expect(radio.className).toContain("flex-[1_0_0]");
    view.done();
  });

  it("Given native props (name, aria-*), then they reach the group", () => {
    const view = mount(
      <Segmented label="Range" options={options} name="range" aria-describedby="hint" />,
    );
    const group = view.host.querySelector('[role="radiogroup"]');
    expect(group?.getAttribute("aria-describedby")).toBe("hint");
    expect(view.host.querySelector('input[name="range"]')).not.toBeNull();
    view.done();
  });
});
