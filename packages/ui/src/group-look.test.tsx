// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-28-1400-servlex-look (B939), what a sheet of the Servlex look is made of.
import type { ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { keepPhoneProps, mount } from "../testing/phone";
import { Dialog, ListRow, MoneyLines, NewGroups, QuestionsBelow } from "./index";

vi.mock("react-native", async (original) => keepPhoneProps(await original<object>()));
vi.mock("./haptic", () => ({ haptic: vi.fn() }));

const DOT = '[data-class*="size-6 shrink-0 rounded-full"]';
const SQUARE_CHECK = ".lucide-check";
const row = (props: object, isNew = true) => {
  const view = mount(
    <NewGroups isOn={isNew}>
      <ListRow title="Dani" onPress={vi.fn()} {...props} />
    </NewGroups>,
  );
  const found = {
    dots: view.host.querySelectorAll(DOT).length,
    checks: view.host.querySelectorAll(SQUARE_CHECK).length,
  };
  view.done();
  return found;
};

describe("a row in a sheet", () => {
  it("Given one to pick, then each row has a round dot, picked or not; several has a check and no dot; found while typing has neither", () => {
    expect([row({ picked: true }), row({ picked: false })]).toEqual([
      { dots: 1, checks: 0 },
      { dots: 1, checks: 0 },
    ]);
    expect(row({ checked: true })).toEqual({ dots: 0, checks: 1 });
    expect(row({ picked: false, isFound: true })).toEqual({ dots: 0, checks: 0 });
  });

  it("Given today's look, then a picked row has its check and no dot", () => {
    expect(row({ picked: true }, false)).toEqual({ dots: 0, checks: 1 });
    expect(row({ picked: false }, false)).toEqual({ dots: 0, checks: 0 });
  });
});

describe("an amount that changes", () => {
  const change = { before: "$96.00", after: "$88.00", read: "it was $96.00, now $88.00" };
  const lines = [{ key: "tech", label: "Chris keeps 40%", amount: "$96.00 → $88.00", change }];

  it("Given the Servlex look, then the old one is struck through and both are read aloud", () => {
    const view = mount(
      <NewGroups>
        <MoneyLines lines={lines} />
      </NewGroups>,
    );
    expect(view.host.querySelector('[data-class*="line-through"]')?.textContent).toBe("$96.00");
    expect(view.host.querySelector("[aria-label]")?.getAttribute("aria-label")).toBe(
      "Chris keeps 40%, it was $96.00, now $88.00",
    );
    view.done();
  });

  it("Given today's look, then it is one line with nothing struck through", () => {
    const view = mount(<MoneyLines lines={lines} />);
    expect(view.host.querySelector('[data-class*="line-through"]')).toBeNull();
    expect(view.host.textContent).toContain("$96.00 → $88.00");
    view.done();
  });
});

describe("a question from the bottom", () => {
  const ask = (props: object): ReactElement => (
    <QuestionsBelow isOn insets={{ top: 0, bottom: 0 }} closeLabel="Close">
      <Dialog
        inline
        visible
        title="Stop offering Rekey?"
        body="Past jobs keep it."
        main={{ label: "Stop offering it", onPress: vi.fn(), danger: true }}
        second={{ label: "Keep it", onPress: vi.fn() }}
        onClose={vi.fn()}
        {...props}
      />
    </QuestionsBelow>
  );
  const waysOut = (host: HTMLElement) =>
    [
      host.querySelector('[aria-hidden="true"][tabindex]'),
      host.querySelector('[aria-label="Close"]'),
    ] as (HTMLElement | null)[];

  it("Given nothing is on its way, then a press on the page behind closes it, as the X does", () => {
    const onClose = vi.fn();
    const view = mount(ask({ onClose }));
    for (const way of waysOut(view.host)) way?.click();
    expect(onClose).toHaveBeenCalledTimes(2);
    view.done();
  });

  it.each(["main", "second"])("Given %s is on its way, then neither closes it", (which) => {
    const onClose = vi.fn();
    const way = { label: "Log out", onPress: vi.fn(), loading: true };
    const view = mount(ask({ onClose, [which]: way }));
    for (const one of waysOut(view.host)) one?.click();
    expect(onClose).not.toHaveBeenCalled();
    view.done();
  });
});
