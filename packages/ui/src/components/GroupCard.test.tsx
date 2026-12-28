// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-22-2011-phone-primitives. Looks and sizes: visual/phone-primitives.spec.ts.
import { describe, expect, it, vi } from "vitest";
import { mount, textElement } from "../../testing/phone";
import { Button, GroupCard, ListRow, NewGroups } from "../index";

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

  it("Given a line and a boxed action, then the line is under the heading, not in it, and the button is there", () => {
    const view = mount(
      <GroupCard
        title="Dani owes $310.00"
        line="6 jobs since Fri, Dec 18"
        hasBoxedAction
        action={<Button variant="secondary">Settle up</Button>}
      />,
    );

    expect(headings(view.host)).toEqual(["Dani owes $310.00"]);
    expect(view.host.textContent).toBe("Dani owes $310.006 jobs since Fri, Dec 18Settle up");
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

// Spec: agent-os/specs/2026-12-23-1646-phone-jobs-v4 (B505), "Shared parts". Where it is drawn: visual/phone-jobs.spec.ts.
describe("@jovi/ui GroupCard with a count", () => {
  it("Given `GroupCard` with a count, then the count is after the title on the band, and not in the heading", () => {
    const view = mount(
      <GroupCard title="Needs you" count="3">
        <ListRow title="Kevin Brooks" />
      </GroupCard>,
    );

    const heading = view.one("heading");

    expect(view.host.textContent).toBe("Needs you3Kevin Brooks");
    expect(heading.textContent).toBe("Needs you");
    expect(heading.contains(textElement(view.host, "3"))).toBe(false);
    view.done();
  });

  it("Given `GroupCard` without a count, then nothing changes", () => {
    const view = mount(
      <GroupCard title="Needs you">
        <ListRow title="Kevin Brooks" />
      </GroupCard>,
    );

    expect(view.host.textContent).toBe("Needs youKevin Brooks");
    view.done();
  });
});

// Spec: agent-os/specs/2026-12-23-2125-phone-my-month (B462): a day of My week.
describe("@jovi/ui GroupCard with an amount", () => {
  it("Given `GroupCard` with an amount, then the amount is after the title on the band, and not in the heading", () => {
    const view = mount(
      <GroupCard title="Saturday 19" amount="$161.00">
        <ListRow title="Lockout" amount="$42.00" />
      </GroupCard>,
    );

    const heading = view.one("heading");

    expect(view.host.textContent).toBe("Saturday 19$161.00Lockout$42.00");
    expect(heading.textContent).toBe("Saturday 19");
    view.done();
  });
});

// Spec: agent-os/specs/2026-12-28-1400-servlex-look (B902): the cards of today's pages on a page of the new look.
describe("@jovi/ui GroupCard inside NewGroups", () => {
  it("Given NewGroups, then the title is still a heading, and all that the card said is there in the same order", () => {
    const view = mount(
      <NewGroups>
        <GroupCard
          title="Who can take it"
          titleStep="needsTech"
          line="Free first"
          count="3"
          note="Two are off today"
          action={<Button variant="secondary">All</Button>}
        >
          <ListRow title="Dana Fox" />
        </GroupCard>
      </NewGroups>,
    );
    expect(headings(view.host)).toEqual(["Who can take it"]);
    expect(view.host.textContent).toBe("Who can take itFree first3AllDana FoxTwo are off today");
    view.done();
  });
  it("Given only a title and an action, then no empty card is under them", () => {
    const view = mount(
      <NewGroups>
        <GroupCard title="Parts" />
      </NewGroups>,
    );
    expect(view.host.querySelector(".bg-bg-card")).toBeNull();
    view.done();
  });
});
