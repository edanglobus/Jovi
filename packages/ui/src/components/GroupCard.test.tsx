// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-22-2011-phone-primitives. Looks and sizes: visual/phone-primitives.spec.ts.
import { describe, expect, it, vi } from "vitest";
import { mount } from "../../testing/phone";
import { GroupCard, ListRow } from "../index";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));

const headings = (host: HTMLElement) =>
  [...host.querySelectorAll('[role="heading"], h1, h2, h3')].map((item) => item.textContent);

describe("@jovi/ui GroupCard", () => {
  it("Given a GroupCard with a title and three rows, then the title is a heading", () => {
    const view = mount(
      <GroupCard title="Needs you">
        <ListRow title="Kevin Brooks" />
        <ListRow title="James Carter" />
        <ListRow title="Linda Park" />
      </GroupCard>,
    );

    const found = headings(view.host);

    expect(found).toEqual(["Needs you"]);
    expect(view.host.textContent).toBe("Needs youKevin BrooksJames CarterLinda Park");
    view.done();
  });

  it("Given no title, then there is no heading; given note, then it is under the rows, or in their place", () => {
    const view = mount(
      <GroupCard note="Two more tomorrow">
        <ListRow title="Kevin Brooks" />
      </GroupCard>,
    );
    expect(headings(view.host)).toEqual([]);
    expect(view.host.textContent).toBe("Kevin BrooksTwo more tomorrow");

    view.show(<GroupCard title="Needs you" note="Nothing needs you" />);

    expect(view.host.textContent).toBe("Needs youNothing needs you");
    view.done();
  });
});
