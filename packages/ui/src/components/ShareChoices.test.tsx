// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-23-1434-phone-team-invites (B480), "Shared and UI". Looks: stories.spec.ts.
import { describe, expect, it, vi } from "vitest";
import { mount, press, readAloud } from "../../testing/phone";
import { ShareChoices } from "../index";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));

const LESS = "Less 1 percent";
const MORE = "More 1 percent";
const byName = (host: HTMLElement, name: string) =>
  host.querySelector<HTMLElement>(`[aria-label="${name}"]`);

function show(picked: "follow" | "custom") {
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
});
