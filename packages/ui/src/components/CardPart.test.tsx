// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-24-0642-phone-last-screens-v4 (B354), "Shell and shared parts": one row of a
// card as its own item of a list. React Native Web turns the corner styles into classes, so read them there.
import { expect, it, vi } from "vitest";
import { mount } from "../../testing/phone";
import { CardPart, ListRow } from "../index";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));

/** The part's own corners: top start, bottom start and the line under it. */
function edges(isFirst: boolean, isLast: boolean) {
  const view = mount(
    <CardPart title={isFirst ? "Newest first" : undefined} isFirst={isFirst} isLast={isLast}>
      <ListRow title="Maria Lopez" />
    </CardPart>,
  );
  const style = getComputedStyle(view.host.firstElementChild as HTMLElement);
  const isFlat = (value: string) => value === "0px" || value === "0";
  const found = {
    words: view.host.textContent,
    flatTop: isFlat(style.borderTopLeftRadius),
    flatBottom: isFlat(style.borderBottomLeftRadius),
    noLineUnder: isFlat(style.borderBottomWidth),
  };
  view.done();
  return found;
}

it("Given the parts of one card, then only the first has the title and round top corners, and only the last round bottom corners", () => {
  const first = edges(true, false);
  const middle = edges(false, false);
  const last = edges(false, true);

  expect(first).toEqual({
    words: "Newest firstMaria Lopez",
    flatTop: false,
    flatBottom: true,
    noLineUnder: true,
  });
  expect(middle).toEqual({
    words: "Maria Lopez",
    flatTop: true,
    flatBottom: true,
    noLineUnder: true,
  });
  expect(last).toMatchObject({ words: "Maria Lopez", flatTop: true, flatBottom: false });
});

// Spec: agent-os/specs/2026-12-24-0910-customers-last-served (B600)
it("Given a first part with a count, then the count is after the title, as in a GroupCard", () => {
  const view = mount(
    <CardPart title="Jobs" count="Newest first" isFirst isLast>
      <ListRow title="Lockout" />
    </CardPart>,
  );

  expect(view.host.textContent).toBe("JobsNewest firstLockout");
  view.done();
});
