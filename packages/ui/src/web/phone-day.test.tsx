// Spec: agent-os/specs/2026-12-28-1400-servlex-look (Web on a phone, B951).
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Button, DayNumbers, DayTiles, EmptyState, GroupCard, JobRow, StepCard } from "./index";

const html = (node: React.ReactElement) => renderToStaticMarkup(node);
const nothing = () => undefined;

describe("Today in a phone's window", () => {
  it("Given a tile, then it is a button that says its whole meaning and if it is on", () => {
    const tile = {
      id: "needsTech",
      label: "Needs a tech",
      count: 2,
      spoken: "Needs a tech, 2 jobs",
      icon: "user",
      color: "needsTech",
      on: true,
    } as const;
    const words = html(<DayTiles label="Show only" tiles={[tile]} onPress={nothing} />);

    expect(words).toContain('aria-label="Needs a tech, 2 jobs"');
    expect(words).toContain('aria-pressed="true"');
    expect(words).toContain("border-step-needs-tech");
  });

  it("Given the money, then each number has its name, and what is theirs is green", () => {
    const words = html(
      <DayNumbers items={[{ label: "Left for you", value: "$977", isTheirs: true }]} />,
    );

    expect(words).toMatch(/<dt[^>]*>Left for you<\/dt><dd[^>]*text-step-done-text[^>]*>\$977/);
  });

  it("Given a row, then the name opens it, and a button takes the place of the time", () => {
    const end = { top: "1:00 PM", under: "Dana" };
    const plain = html(<JobRow title="Grace Kim" mark="You" end={end} onOpen={nothing} />);
    const needs = html(<JobRow title="Nina Patel" end={end} action={<Button>Assign</Button>} />);

    expect(plain).toMatch(/<button[^>]*>Grace Kim<\/button>/);
    expect(plain).toContain("You");
    expect(plain).toContain("1:00 PM");
    expect(needs).toContain("Assign");
    expect(needs).not.toContain("1:00 PM");
  });

  it("Given a group, then its title names it in the step's color, and more rows are one press away", () => {
    const words = html(
      <StepCard
        title="Accepted"
        color="accepted"
        end="8 jobs"
        more={{ label: "Show 4 more", onPress: nothing }}
      >
        <JobRow title="Grace Kim" />
      </StepCard>,
    );

    expect(words).toMatch(/<h2 id="([^"]+)"[^>]*text-step-accepted-text/);
    expect(words).toContain("8 jobs");
    expect(words).toContain("Show 4 more");
  });

  it("Given a card, then it is white in a phone's window, and a gray button in it stays gray", () => {
    const card = html(
      <GroupCard title="Needs you">
        <li>One</li>
      </GroupCard>,
    );

    expect(card).toContain("flat:phone:bg-bg-card");
    expect(card).toContain("[--pill-fill:var(--color-bg-selected)]");
    expect(html(<Button variant="secondary">Filters</Button>)).toContain("--pill-fill");
    for (const other of [
      <StepCard key="step" title="Accepted">
        <JobRow title="Grace Kim" line="$95 not paid" lineColor="late" />
      </StepCard>,
      <EmptyState key="empty" title="No jobs" object="/search.webp" />,
    ]) {
      expect(html(other)).toContain("[--pill-fill:var(--color-bg-selected)]");
    }
  });

  it("Given a line that says why, then it has the color of it", () => {
    expect(html(<JobRow title="Grace Kim" line="$95 not paid" lineColor="late" />)).toMatch(
      /text-step-late-text[^>]*>\$95 not paid/,
    );
  });
});
