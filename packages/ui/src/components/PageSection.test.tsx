// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-24-0642-phone-last-screens-v4 (B354), "Shell and shared parts".
import { expect, it, vi } from "vitest";
import { mount } from "../../testing/phone";
import { GroupCard, ListRow, PageSection } from "../index";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));

it("Given a PageSection, then its title is a heading over the card", () => {
  const view = mount(
    <PageSection title="Your account">
      <GroupCard>
        <ListRow title="Help" />
      </GroupCard>
    </PageSection>,
  );

  const heading = view.one("heading");

  expect(heading.textContent).toBe("Your account");
  expect(view.host.textContent).toBe("Your accountHelp");
  view.done();
});
