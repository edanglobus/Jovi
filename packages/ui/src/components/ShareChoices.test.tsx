// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-23-1434-phone-team-invites (B480), "Shared and UI". Looks: stories.spec.ts.
import { describe, expect, it, vi } from "vitest";
import { hold, mount, press, readAloud } from "../../testing/phone";
import { ShareChoices } from "../index";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));
vi.mock("react-native", async (load) =>
  (await import("../../testing/phone")).keepPhoneProps(await load<object>()),
);

const LESS = "Less 1 percent";
const MORE = "More 1 percent";
const byName = (host: HTMLElement, name: string) =>
  host.querySelector<HTMLElement>(`[aria-label="${name}"]`);

function show(picked: "follow" | "custom", disabled = false) {
  const onPick = vi.fn();
  const onStep = vi.fn();
  const view = mount(
    <ShareChoices
      follow={{
        label: "Business default",
        detail: "35% of each job, after parts",
        picked: picked === "follow",
      }}
      custom={{
        label: "Only for Luis",
        hint: "Pick another share",
        picked: picked === "custom",
        percent: 41,
        less: LESS,
        more: MORE,
      }}
      onPick={onPick}
      onStep={onStep}
      disabled={disabled}
    />,
  );
  return { ...view, onPick, onStep };
}

describe("@jovi/ui ShareChoices", () => {
  it("Given the share choices, then − and + can be reached by a screen reader outside the radio, also in Owner job and Job types", () => {
    const view = show("custom");
    const steps = [LESS, MORE].map((name) => byName(view.host, name));

    for (const step of steps) press(step as HTMLElement);

    // VoiceOver reads a radio as one thing: what is inside it can't be reached.
    expect(steps.map((step) => step?.closest('[role="radio"]'))).toEqual([null, null]);
    expect(steps.map((step) => step?.getAttribute("role"))).toEqual(["button", "button"]);
    expect(view.onStep.mock.calls).toEqual([[-1], [1]]);
    expect(view.onPick).not.toHaveBeenCalled();
    expect(view.host.textContent).toContain("41%");
    view.done();
  });

  it("Given a save on its way (`disabled`), then the choices, − and + look and are off, and a press does nothing", () => {
    const view = show("custom", true);
    const parts = [...view.all("radio"), byName(view.host, LESS), byName(view.host, MORE)];

    for (const part of parts) press(part as HTMLElement);

    expect(parts.map((part) => part?.getAttribute("aria-disabled"))).toEqual(Array(4).fill("true"));
    expect(view.one("radiogroup").getAttribute("data-class")).toContain("opacity-50");
    expect(view.onPick).not.toHaveBeenCalled();
    expect(view.onStep).not.toHaveBeenCalled();
    view.done();
  });

  it("Given two choices, then they are radios with their words, the picked one checked, and a press picks", () => {
    const view = show("follow");
    const radios = view.all("radio");

    press(radios[1] as HTMLElement);

    expect(radios.map((radio) => radio.getAttribute("aria-checked"))).toEqual(["true", "false"]);
    expect(radios.map(readAloud)).toEqual([
      expect.stringMatching(/Business default.*35% of each job, after parts/),
      expect.stringMatching(/Only for Luis.*Pick another share/),
    ]);
    expect(view.onPick.mock.calls).toEqual([["custom"]]);
    expect(byName(view.host, LESS)).toBeNull();
    view.done();
  });

  // Spec: agent-os/specs/2026-12-26-1745-app-speed, "A press can be seen"
  it("Given a finger on a choice, or on − or +, then that one looks pressed until the finger lifts", async () => {
    const view = show("custom");
    const choice = view.all("radio")[0] as HTMLElement;
    const more = byName(view.host, MORE) as HTMLElement;

    for (const [part, look, drawn] of [
      [choice, "bg-bg-selected", choice.parentElement],
      [more, "bg-bg-brand-subtle", more],
    ] as const) {
      expect(drawn?.getAttribute("data-class")).not.toContain(look);
      const lift = await hold(part);
      expect(drawn?.getAttribute("data-class")).toContain(look);
      await lift();
      expect(drawn?.getAttribute("data-class")).not.toContain(look);
    }
    view.done();
  });
});
